const mongoose = require('mongoose');
const M = require('../models');
const { fail, found, paginate, list, out } = require('../utils/common');
const { notify, notifyAdmins } = require('./notificationService');
const gateway = require('./paymentGateway');

const tx = (fn) => mongoose.connection.transaction(fn);
const nextNumber = async () => `TX-${await M.Counter.next('payment')}`;

async function providerUser(booking, session) {
  return (await M.ProviderProfile.findById(booking.provider).session(session))?.user;
}

async function record(booking, success, reference, session) {
  const [payment] = await M.Payment.create(
    [{
      number: await nextNumber(), booking: booking._id, amount: booking.price, method: booking.method,
      status: success ? 'Success' : 'Failed', gateway: gateway.name, gatewayRef: reference,
      paidAt: success ? new Date() : undefined,
    }],
    { session },
  );
  return payment;
}

// Online demo payment. The amount always comes from the booking, never from the client.
async function pay(user, bookingId, { simulateFailure = false }) {
  const booking = found(await M.Booking.findOne({ _id: bookingId, customer: user._id }), 'Booking');
  if (booking.method === 'Cash') fail(409, 'This booking is paid in cash after the job.', 'CASH_BOOKING');
  if (booking.status === 'Cancelled') fail(409, 'This booking was cancelled.', 'CANCELLED');
  if (!['Unpaid', 'Failed'].includes(booking.paymentStatus)) fail(409, 'This booking is already paid.', 'ALREADY_PAID');
  const result = await gateway.charge({ amount: booking.price, method: booking.method, simulateFailure });
  return tx(async (session) => {
    const updated = await M.Booking.findOneAndUpdate(
      { _id: booking._id, status: { $ne: 'Cancelled' }, paymentStatus: { $in: ['Unpaid', 'Failed'] } },
      { paymentStatus: result.success ? 'Paid' : 'Failed' },
      { returnDocument: 'after', session },
    );
    if (!updated) fail(409, 'This booking has just changed. Please refresh.', 'CONFLICT');
    const payment = await record(booking, result.success, result.reference, session);
    if (result.success) {
      await notify(user._id, `Payment received for ${booking.number} (demo)`, 'payment', session);
      await notify(await providerUser(booking, session), `Payment recorded for ${booking.number} (demo)`, 'payment', session);
    }
    return { payment: out(payment), paymentStatus: updated.paymentStatus, simulated: true };
  });
}

async function cashCollected(provider, bookingId) {
  const booking = found(await M.Booking.findOne({ _id: bookingId, provider: provider._id }), 'Booking');
  return tx(async (session) => {
    const updated = await M.Booking.findOneAndUpdate(
      { _id: booking._id, method: 'Cash', status: 'Completed', paymentStatus: 'Unpaid' },
      { paymentStatus: 'Paid' },
      { returnDocument: 'after', session },
    );
    if (!updated) fail(409, 'Cash can be recorded once, for a completed cash booking.', 'NOT_COLLECTABLE');
    const payment = await record(booking, true, 'CASH', session);
    await notify(booking.customer, `Cash payment recorded for ${booking.number} (demo)`, 'payment', session);
    return { payment: out(payment), paymentStatus: 'Paid', simulated: true };
  });
}

async function refundForCancellation(booking, reason, session) {
  const payment = await M.Payment.findOne({ booking: booking._id, status: 'Success' }).session(session);
  if (!payment) return;
  // Reopens an earlier rejected request, because the job will now never happen.
  await M.Refund.findOneAndUpdate(
    { payment: payment._id },
    {
      $set: { status: 'Requested', reason: (reason || 'Booking cancelled').slice(0, 500) },
      $unset: { decidedBy: 1, decidedAt: 1 },
      $setOnInsert: { booking: booking._id, customer: booking.customer },
    },
    { upsert: true, session, setDefaultsOnInsert: true },
  );
  await notifyAdmins(`Refund requested for ${booking.number} (booking cancelled)`, 'refund', session);
}

async function requestRefund(user, { bookingId, reason }) {
  const booking = found(await M.Booking.findOne({ _id: bookingId, customer: user._id }), 'Booking');
  const payment = await M.Payment.findOne({ booking: booking._id, status: 'Success' });
  if (booking.paymentStatus !== 'Paid' || !payment) fail(409, 'Only paid bookings can be refunded.', 'NOT_REFUNDABLE');
  if (await M.Refund.exists({ payment: payment._id })) fail(409, 'A refund was already requested for this payment.', 'REFUND_EXISTS');
  const refund = await M.Refund.create({ payment: payment._id, booking: booking._id, customer: user._id, reason });
  await notifyAdmins(`Refund requested for ${booking.number}`, 'refund');
  return refund;
}

async function decideRefund(admin, id, { decision, note }) {
  return tx(async (session) => {
    const refund = await M.Refund.findOneAndUpdate(
      { _id: id, status: 'Requested' },
      { status: decision, note, decidedBy: admin._id, decidedAt: new Date() },
      { returnDocument: 'after', session },
    );
    if (!refund) fail(409, 'This refund does not exist or was already decided.', 'ALREADY_DECIDED');
    const booking = await M.Booking.findById(refund.booking).session(session);
    if (decision === 'Refunded') {
      booking.paymentStatus = 'Refunded';
      await booking.save({ session });
      await notify(await providerUser(booking, session), `Payment for ${booking.number} was refunded (demo)`, 'refund', session);
    }
    await notify(refund.customer, `Refund ${decision.toLowerCase()} for ${booking.number} (demo)`, 'refund', session);
    return out(refund);
  });
}

async function payments(user, f) {
  const filter = f.status ? { status: f.status } : {};
  if (user.role !== 'admin') {
    const profile = user.role === 'provider' ? await M.ProviderProfile.findOne({ user: user._id }) : null;
    const mine = user.role === 'customer' ? { customer: user._id } : { provider: profile?._id ?? null };
    filter.booking = { $in: await M.Booking.find(mine).distinct('_id') };
  }
  const result = await paginate(M.Payment, filter, f, { populate: { path: 'booking', select: 'number providerName customerName status' } });
  const refunds = await M.Refund.find({ payment: { $in: result.docs.map((p) => p._id) } });
  const byPayment = new Map(refunds.map((r) => [String(r.payment), r]));
  return list(result, (p) => ({
    ...out(p),
    booking: out(p.booking),
    refund: byPayment.has(p.id) ? { id: byPayment.get(p.id).id, status: byPayment.get(p.id).status } : null,
  }));
}

async function refunds(user, f) {
  const filter = { ...(f.status && { status: f.status }), ...(user.role !== 'admin' && { customer: user._id }) };
  const result = await paginate(M.Refund, filter, f, { populate: [{ path: 'booking', select: 'number providerName customerName status price' }] });
  return list(result, (r) => ({ ...out(r), booking: out(r.booking) }));
}

module.exports = { pay, cashCollected, requestRefund, decideRefund, refundForCancellation, payments, refunds };
