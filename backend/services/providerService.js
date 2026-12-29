const mongoose = require('mongoose');
const M = require('../models');
const C = require('../utils/constants');
const time = require('../utils/time');
const { fail, found, paginate, list, out } = require('../utils/common');
const { notifyAdmins } = require('./notificationService');
const { searchText } = require('./authService');

async function mine(user) {
  return found(await M.ProviderProfile.findOne({ user: user._id }).populate('category', 'name'), 'Provider profile');
}
const view = (p) => ({ ...out(p), category: p.category?.name, searchText: undefined, user: undefined });

const profile = async (user) => view(await mine(user));

async function updateProfile(user, changes) {
  const p = await mine(user);
  if (changes.neighbourhood && !C.HOODS[p.city].includes(changes.neighbourhood)) {
    fail(400, 'That neighbourhood is not in your city.', 'VALIDATION_ERROR');
  }
  p.set(changes);
  p.searchText = searchText(p, p.category?.name);
  await p.save();
  return view(p);
}

async function resubmit(user) {
  const p = await mine(user);
  if (!['Rejected', 'Info Requested'].includes(p.status)) fail(409, 'Your application cannot be resubmitted now.', 'BAD_STATE');
  p.status = 'Pending';
  p.statusReason = '';
  await p.save();
  await notifyAdmins(`Provider application resubmitted: ${p.displayName}`, 'provider');
  return view(p);
}

const serviceView = (s) => ({ id: s.id, name: s.name, price: s.price, minutes: s.minutes, active: s.active });

async function services(provider) {
  const docs = await M.Service.find({ provider: provider._id, deleted: false }).sort({ createdAt: 1, _id: 1 });
  return { items: docs.map(serviceView) };
}
const addService = async (provider, data) => serviceView(await M.Service.create({ ...data, provider: provider._id }));

async function ownService(provider, id) {
  return found(await M.Service.findOne({ _id: id, provider: provider._id, deleted: false }), 'Service');
}
async function updateService(provider, id, changes) {
  const s = await ownService(provider, id);
  s.set(changes);
  await s.save();
  return serviceView(s);
}
async function deleteService(provider, id) {
  const s = await ownService(provider, id);
  Object.assign(s, { deleted: true, active: false }); // old bookings keep their reference
  await s.save();
}

async function availability(provider) {
  const a = (await M.Availability.findOne({ provider: provider._id })) || new M.Availability({ provider: provider._id });
  return { days: a.days, start: a.start, end: a.end, maxPerDay: a.maxPerDay, offDates: a.offDates };
}
async function saveAvailability(provider, data) {
  const a = (await M.Availability.findOne({ provider: provider._id })) || new M.Availability({ provider: provider._id });
  a.set({ ...data, days: [...new Set(data.days)].sort(), offDates: [...new Set(data.offDates)].sort() });
  await a.save();
  return availability(provider);
}

async function calendar(provider) {
  const a = await availability(provider);
  const start = time.today();
  const bookings = await M.Booking.find({
    provider: provider._id, holdsSlot: true, date: { $gte: start, $lte: time.addDays(start, 13) },
  }).sort({ date: 1, slot: 1 });
  return {
    days: Array.from({ length: 14 }, (_, i) => {
      const date = time.addDays(start, i);
      return {
        date,
        working: a.days.includes(time.weekday(date)) && !a.offDates.includes(date),
        bookings: bookings.filter((b) => b.date === date).map((b) => ({ id: b.id, number: b.number, slot: b.slot, customerName: b.customerName, status: b.status })),
      };
    }),
  };
}

const sum = (rows) => rows.reduce((s, b) => s + b.price, 0);

// Withdrawable money = completed AND paid jobs without an open refund, minus payouts requested or approved.
async function earnings(provider, session = null) {
  const bookings = await M.Booking.find({ provider: provider._id }).session(session);
  const disputed = new Set(
    (await M.Refund.find({ booking: { $in: bookings.map((b) => b._id) }, status: 'Requested' }, 'booking').session(session)).map((r) => String(r.booking)),
  );
  const earned = bookings.filter((b) => b.status === 'Completed' && b.paymentStatus === 'Paid' && !disputed.has(b.id));
  const payouts = await M.PayoutRequest.find({ provider: provider._id, status: { $ne: 'Rejected' } }).session(session);
  const completed = bookings.filter((b) => b.status === 'Completed');
  return {
    total: sum(earned),
    available: Math.max(0, sum(earned) - payouts.reduce((s, p) => s + p.amount, 0)),
    pendingPayments: sum(bookings.filter((b) => ['Confirmed', 'In Progress', 'Completed'].includes(b.status) && ['Unpaid', 'Failed'].includes(b.paymentStatus))),
    averageBooking: completed.length ? Math.round(sum(completed) / completed.length) : 0,
    byStatus: Object.fromEntries(C.BOOKING_STATUS.map((s) => [s, bookings.filter((b) => b.status === s).length])),
  };
}

async function payouts(provider, f) {
  return list(await paginate(M.PayoutRequest, { provider: provider._id }, f), out);
}

async function requestPayout(provider) {
  const number = `PO-${await M.Counter.next('payout')}`;
  return mongoose.connection.transaction(async (session) => {
    if (await M.PayoutRequest.exists({ provider: provider._id, status: 'Requested' }).session(session)) {
      fail(409, 'You already have a payout request waiting for approval.', 'PAYOUT_PENDING');
    }
    const { available } = await earnings(provider, session);
    if (available <= 0) fail(409, 'No available balance to request.', 'NO_BALANCE');
    const [payout] = await M.PayoutRequest.create([{ number, provider: provider._id, amount: available }], { session });
    await notifyAdmins(`Payout requested by ${provider.displayName}`, 'payout', session);
    return out(payout);
  });
}

module.exports = {
  profile, updateProfile, resubmit, services, addService, updateService, deleteService,
  availability, saveAvailability, calendar, earnings, payouts, requestPayout,
};
