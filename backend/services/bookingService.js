const mongoose = require('mongoose');
const M = require('../models');
const C = require('../utils/constants');
const time = require('../utils/time');
const { fail, found, paginate, list, out } = require('../utils/common');
const { escapeRegex } = require('../utils/text');
const { notify, notifyAdmins } = require('./notificationService');
const paymentService = require('./paymentService');

const tx = (fn) => mongoose.connection.transaction(fn);

async function bookableProvider(id) {
  const p = await M.ProviderProfile.findById(id).populate('category').populate('user', 'suspended');
  if (!p || p.status !== 'Approved' || p.user?.suspended || !p.category?.active) {
    fail(409, 'This provider cannot be booked right now.', 'NOT_BOOKABLE');
  }
  return p;
}

// Free slots for one date, following the provider's working days, hours, daily limit and existing bookings.
async function freeSlots(providerId, date, { session = null, exclude = null, availability } = {}) {
  const a = availability || (await M.Availability.findOne({ provider: providerId }).session(session)) || new M.Availability({ provider: providerId });
  if (date < time.today() || !a.days.includes(time.weekday(date)) || a.offDates.includes(date)) return [];
  const taken = await M.Booking.find({ provider: providerId, date, holdsSlot: true, _id: { $ne: exclude } }, 'slot').session(session);
  if (taken.length >= a.maxPerDay) return [];
  return C.SLOTS.filter(
    (s) => s >= a.start && s <= a.end && !taken.some((b) => b.slot === s) && (date > time.today() || s > time.nowTime()),
  );
}

// Writing to the availability document makes simultaneous bookings for one provider run one at a time,
// so the daily limit cannot be exceeded.
async function claimSlot(providerId, date, slot, session, exclude) {
  const availability = await M.Availability.findOneAndUpdate(
    { provider: providerId },
    { $inc: { revision: 1 } },
    { upsert: true, returnDocument: 'after', session, setDefaultsOnInsert: true },
  );
  if (!(await freeSlots(providerId, date, { session, exclude, availability })).includes(slot)) {
    fail(409, 'No free slot at that time. Choose another date or time.', 'SLOT_UNAVAILABLE');
  }
}

async function slots(providerId, date) {
  await bookableProvider(providerId);
  return { date, slots: await freeSlots(providerId, date) };
}

async function create(user, data) {
  const provider = await bookableProvider(data.providerId);
  const service = await M.Service.findOne({ _id: data.serviceId, provider: provider._id, active: true, deleted: false });
  if (!service) fail(400, 'That service is not available.', 'SERVICE_UNAVAILABLE');
  const number = `FIX-${time.today().slice(0, 4)}-${await M.Counter.next('booking', 1047)}`;
  return tx(async (session) => {
    await claimSlot(provider._id, data.date, data.slot, session);
    const [booking] = await M.Booking.create(
      [{
        number, customer: user._id, provider: provider._id, service: service._id,
        serviceName: service.name, categoryName: provider.category.name,
        providerName: provider.displayName, customerName: user.name,
        price: service.price, // snapshot: later price changes do not affect this booking
        date: data.date, slot: data.slot, address: data.address, problem: data.problem, method: data.method,
        history: [{ status: 'Pending', by: user._id }],
      }],
      { session },
    );
    await notify(provider.user?._id, `New booking request ${number} from ${user.name}`, 'booking', session);
    await notifyAdmins(`Booking ${number} created`, 'booking', session);
    return booking;
  });
}

async function profileId(user) {
  return (await M.ProviderProfile.findOne({ user: user._id }, '_id'))?._id ?? null;
}

// The records a user may see. Everything else behaves as "not found".
async function scope(user) {
  if (user.role === 'admin') return {};
  if (user.role === 'customer') return { customer: user._id };
  return { provider: await profileId(user) };
}

async function get(user, id) {
  return found(await M.Booking.findOne({ _id: id, ...(await scope(user)) }), 'Booking');
}

function filterOf(f) {
  const filter = {};
  if (f.status) filter.status = f.status;
  if (f.category) filter.categoryName = f.category;
  if (f.from || f.to) filter.date = { ...(f.from && { $gte: f.from }), ...(f.to && { $lte: f.to }) };
  if (f.q) {
    const rx = new RegExp(escapeRegex(f.q), 'i');
    filter.$or = ['number', 'customerName', 'providerName', 'serviceName'].map((k) => ({ [k]: rx }));
  }
  return filter;
}

// Adds what the dashboard buttons need to know: has it been reviewed or had a refund?
async function decorate(docs) {
  const ids = docs.map((b) => b._id);
  const [reviews, refunds] = await Promise.all([
    M.Review.find({ booking: { $in: ids } }, 'booking'),
    M.Refund.find({ booking: { $in: ids } }, 'booking status'),
  ]);
  const reviewed = new Set(reviews.map((r) => String(r.booking)));
  const refund = new Map(refunds.map((r) => [String(r.booking), r.status]));
  return docs.map((d) => {
    const { history, holdsSlot, ...b } = out(d);
    return { ...b, reviewed: reviewed.has(b.id), refundStatus: refund.get(b.id) || null };
  });
}

async function all(user, f) {
  const result = await paginate(M.Booking, { ...filterOf(f), ...(await scope(user)) }, f, { sort: { date: -1, slot: -1, _id: -1 } });
  const items = await decorate(result.docs);
  return { ...list(result, (x) => x), items };
}

const ALLOWED = {
  customer: { Cancelled: ['Pending', 'Confirmed'] },
  provider: { Confirmed: ['Pending'], Cancelled: ['Pending'], 'In Progress': ['Confirmed'], Completed: ['In Progress'] },
  admin: { Cancelled: ['Pending', 'Confirmed'] },
};

async function setStatus(user, id, { status, reason }) {
  if (user.role === 'provider') {
    const p = await M.ProviderProfile.findOne({ user: user._id });
    if (p?.status !== 'Approved') fail(403, 'Your provider application is not approved yet.', 'PROVIDER_NOT_APPROVED');
  }
  const current = await get(user, id);
  const from = ALLOWED[user.role][status];
  if (!from) fail(403, 'You are not allowed to make that status change.', 'FORBIDDEN');
  if (!from.includes(current.status) || !C.BOOKING_TRANSITIONS[current.status].includes(status)) {
    fail(409, `A ${current.status} booking cannot be changed to ${status}.`, 'BAD_TRANSITION');
  }
  return tx(async (session) => {
    const booking = await M.Booking.findOneAndUpdate(
      { _id: current._id, status: current.status }, // fails if someone else changed it first
      { $set: { status, holdsSlot: status !== 'Cancelled' }, $push: { history: { status, by: user._id } } },
      { returnDocument: 'after', session },
    );
    if (!booking) fail(409, 'This booking has just changed. Please refresh.', 'CONFLICT');
    if (status === 'Cancelled' && booking.paymentStatus === 'Paid') {
      await paymentService.refundForCancellation(booking, reason, session);
    }
    const provider = await M.ProviderProfile.findById(booking.provider).session(session);
    const message = `Booking ${booking.number} is now ${status}${reason ? `: ${reason}` : ''}`.slice(0, 300);
    await notify(booking.customer, message, 'booking', session);
    await notify(provider?.user, message, 'booking', session);
    return booking;
  });
}

async function reschedule(user, id, { date, slot }) {
  const current = await get(user, id);
  if (!['Pending', 'Confirmed'].includes(current.status)) fail(409, 'This booking can no longer be moved.', 'BAD_TRANSITION');
  const provider = await bookableProvider(current.provider);
  return tx(async (session) => {
    const newSlot = slot || current.slot;
    await claimSlot(provider._id, date, newSlot, session, current._id);
    const booking = await M.Booking.findOneAndUpdate(
      { _id: current._id, status: current.status },
      { date, slot: newSlot },
      { returnDocument: 'after', session },
    );
    if (!booking) fail(409, 'This booking has just changed. Please refresh.', 'CONFLICT');
    await notify(provider.user?._id, `Booking ${booking.number} moved to ${date} ${newSlot}`, 'booking', session);
    return booking;
  });
}

async function receipt(user, id) {
  const booking = await get(user, id);
  const payment = await M.Payment.findOne({ booking: booking._id, status: 'Success' });
  return {
    booking: (await decorate([booking]))[0],
    payment: out(payment),
    notice: 'Demo receipt. No real payment was taken.',
  };
}

module.exports = { create, all, get, setStatus, reschedule, receipt, slots, freeSlots, decorate, filterOf, profileId };
