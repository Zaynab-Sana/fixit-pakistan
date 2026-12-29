const M = require('../models');
const C = require('../utils/constants');
const { fail, found, paginate, list, out } = require('../utils/common');
const { escapeRegex, norm } = require('../utils/text');
const { notify } = require('./notificationService');
const { searchText } = require('./authService');
const bookings = require('./bookingService');
const toCsv = require('../utils/csv');

const contains = (q) => new RegExp(escapeRegex(q), 'i');

async function overview() {
  const [users, activeProviders, pendingApprovals, total, completed, openComplaints, openRefunds, openPayouts, volume, byCategory] =
    await Promise.all([
      M.User.countDocuments(),
      M.ProviderProfile.countDocuments({ status: 'Approved' }),
      M.ProviderProfile.countDocuments({ status: 'Pending' }),
      M.Booking.countDocuments(),
      M.Booking.countDocuments({ status: 'Completed' }),
      M.Complaint.countDocuments({ status: 'Open' }),
      M.Refund.countDocuments({ status: 'Requested' }),
      M.PayoutRequest.countDocuments({ status: 'Requested' }),
      // Demo volume: money currently held as paid (refunded bookings excluded).
      M.Booking.aggregate([{ $match: { paymentStatus: 'Paid' } }, { $group: { _id: null, sum: { $sum: '$price' } } }]),
      M.Booking.aggregate([{ $group: { _id: '$categoryName', n: { $sum: 1 } } }]),
    ]);
  return {
    users, activeProviders, pendingApprovals, bookings: total, completed, openComplaints, openRefunds, openPayouts,
    demoVolume: volume[0]?.sum || 0,
    bookingsByCategory: Object.fromEntries(byCategory.map((c) => [c._id, c.n])),
  };
}

async function userRows(docs) {
  const counts = await M.Booking.aggregate([{ $match: { customer: { $in: docs.map((u) => u._id) } } }, { $group: { _id: '$customer', n: { $sum: 1 } } }]);
  const n = new Map(counts.map((c) => [String(c._id), c.n]));
  return docs.map((u) => ({ ...u.toPublic(), bookings: n.get(u.id) || 0 }));
}

async function users(f) {
  const filter = {};
  if (f.role) filter.role = f.role;
  if (f.suspended !== undefined) filter.suspended = f.suspended;
  if (f.q) filter.$or = [{ name: contains(f.q) }, { email: contains(f.q) }, { role: contains(f.q) }];
  const result = await paginate(M.User, filter, f);
  return { ...list(result, (x) => x), items: await userRows(result.docs) };
}
async function user(id) {
  const u = found(await M.User.findById(id), 'User');
  return (await userRows([u]))[0];
}
async function setSuspended(id, suspended) {
  const u = found(await M.User.findById(id), 'User');
  if (u.role === 'admin') fail(403, 'Admin accounts cannot be suspended.', 'FORBIDDEN');
  u.suspended = suspended;
  u.tokenVersion += 1; // reactivating must not revive an old session
  await u.save();
  return u.toPublic();
}

async function providers(f) {
  const filter = {};
  if (f.status) filter.status = f.status;
  if (f.city) filter.city = f.city;
  if (f.q) filter.searchText = { $regex: escapeRegex(norm(f.q)) };
  const result = await paginate(M.ProviderProfile, filter, f, {
    populate: [{ path: 'category', select: 'name' }, { path: 'user', select: 'name email' }],
  });
  return list(result, (p) => ({
    ...out(p), searchText: undefined, category: p.category?.name, user: undefined, email: p.user?.email || null,
  }));
}

async function setProviderStatus(id, { status, reason }) {
  const p = found(await M.ProviderProfile.findById(id), 'Provider');
  if (p.status === status) fail(409, `This application is already ${status}.`, 'NO_CHANGE');
  p.status = status;
  p.statusReason = reason || '';
  await p.save();
  const text = { Approved: 'approved', Rejected: 'rejected', 'Info Requested': 'waiting for more information' }[status];
  await notify(p.user, `Your provider application was ${text}${reason ? `: ${reason}` : ''}`.slice(0, 300), 'provider');
  return { id: p.id, status, statusReason: p.statusReason };
}

async function categories() {
  const docs = await M.ServiceCategory.find().sort({ createdAt: 1, _id: 1 });
  return { items: docs.map(out) };
}
async function duplicateName(name, except) {
  const rx = new RegExp(`^${escapeRegex(name)}$`, 'i');
  if (await M.ServiceCategory.exists({ name: rx, _id: { $ne: except } })) fail(409, 'That category already exists.', 'DUPLICATE');
}
async function addCategory(data) {
  await duplicateName(data.name);
  return out(await M.ServiceCategory.create(data));
}
async function updateCategory(id, changes) {
  const c = found(await M.ServiceCategory.findById(id), 'Category');
  const renamed = changes.name && changes.name !== c.name;
  if (renamed) await duplicateName(changes.name, c._id);
  c.set(changes);
  await c.save();
  if (renamed) {
    for (const p of await M.ProviderProfile.find({ category: c._id })) {
      p.searchText = searchText(p, c.name);
      await p.save();
    }
  }
  return out(c);
}
async function deleteCategory(id) {
  const c = found(await M.ServiceCategory.findById(id), 'Category');
  if (c.builtIn) fail(409, 'Built-in categories can be deactivated but not deleted.', 'BUILT_IN');
  if (await M.ProviderProfile.exists({ category: c._id })) fail(409, 'Providers use this category. Deactivate it instead.', 'IN_USE');
  await c.deleteOne();
}

async function payouts(f) {
  const result = await paginate(M.PayoutRequest, f.status ? { status: f.status } : {}, f, { populate: { path: 'provider', select: 'displayName' } });
  return list(result, (p) => ({ ...out(p), provider: undefined, providerName: p.provider?.displayName }));
}
async function decidePayout(admin, id, status) {
  const payout = await M.PayoutRequest.findOneAndUpdate(
    { _id: id, status: 'Requested' },
    { status, decidedBy: admin._id, decidedAt: new Date() },
    { returnDocument: 'after' },
  );
  if (!payout) fail(409, 'This payout does not exist or was already decided.', 'ALREADY_DECIDED');
  const p = await M.ProviderProfile.findById(payout.provider);
  await notify(p?.user, `Payout ${payout.number} ${status.toLowerCase()} (demo)`, 'payout');
  return out(payout);
}

async function report(f) {
  const filter = bookings.filterOf(f);
  const result = await paginate(M.Booking, filter, f, { sort: { date: -1, slot: -1, _id: -1 } });
  const [totals] = await M.Booking.aggregate([
    { $match: filter },
    { $group: { _id: null, value: { $sum: '$price' }, completed: { $sum: { $cond: [{ $eq: ['$status', 'Completed'] }, 1, 0] } } } },
  ]);
  return { ...list(result, (x) => x), items: await bookings.decorate(result.docs), value: totals?.value || 0, completed: totals?.completed || 0 };
}
async function reportCsv(f) {
  const rows = await M.Booking.find(bookings.filterOf(f)).sort({ date: -1, slot: -1 }).limit(10000);
  return toCsv([
    ['Ref', 'Customer', 'Provider', 'Service', 'Date', 'Time', 'Amount', 'Status', 'Payment'],
    ...rows.map((b) => [b.number, b.customerName, b.providerName, b.serviceName, b.date, b.slot, b.price, b.status, b.paymentStatus]),
  ]);
}

async function contactMessages(f) {
  return list(await paginate(M.ContactMessage, {}, f), out);
}

module.exports = {
  overview, users, user, setSuspended, providers, setProviderStatus, categories, addCategory, updateCategory,
  deleteCategory, payouts, decidePayout, report, reportCsv, contactMessages,
};
