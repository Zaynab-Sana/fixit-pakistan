// Notifications, complaints, saved providers, contact form and newsletter.
const M = require('../models');
const { fail, found, paginate, list, out } = require('../utils/common');
const { escapeRegex } = require('../utils/text');
const { notify, notifyAdmins } = require('./notificationService');
const catalog = require('./catalogService');

async function notifications(user, f) {
  const result = await paginate(M.Notification, { user: user._id }, f);
  return { ...list(result, out), unread: await M.Notification.countDocuments({ user: user._id, read: false }) };
}
async function markRead(user, id) {
  found(await M.Notification.findOneAndUpdate({ _id: id, user: user._id }, { read: true }), 'Notification');
}
const markAllRead = (user) => M.Notification.updateMany({ user: user._id, read: false }, { read: true });
async function removeNotification(user, id) {
  found(await M.Notification.findOneAndDelete({ _id: id, user: user._id }), 'Notification');
}

async function addComplaint(user, { bookingId, type, description }) {
  if (bookingId) found(await M.Booking.findOne({ _id: bookingId, customer: user._id }), 'Booking');
  const number = `CMP-${await M.Counter.next('complaint')}`;
  const complaint = await M.Complaint.create({ number, customer: user._id, booking: bookingId || undefined, type, description });
  await notifyAdmins(`New complaint ${number}`, 'complaint');
  return out(complaint);
}

async function complaints(user, f) {
  const filter = user.role === 'admin' ? {} : { customer: user._id };
  if (f.status) filter.status = f.status;
  if (f.priority) filter.priority = f.priority;
  if (f.q) {
    const rx = new RegExp(escapeRegex(f.q), 'i');
    filter.$or = [{ number: rx }, { description: rx }, { type: rx }];
  }
  const result = await paginate(M.Complaint, filter, f, {
    populate: [{ path: 'customer', select: 'name' }, { path: 'booking', select: 'number' }],
  });
  return list(result, (c) => ({
    ...out(c), customer: undefined, customerName: c.customer?.name, booking: undefined, bookingNumber: c.booking?.number || null,
  }));
}

async function updateComplaint(id, changes) {
  const c = found(await M.Complaint.findById(id), 'Complaint');
  c.set(changes);
  await c.save();
  await notify(c.customer, `Complaint ${c.number} is now ${c.status}`, 'complaint');
  return out(c);
}

async function saved(user) {
  const rows = await M.SavedProvider.find({ customer: user._id }).sort({ createdAt: -1 });
  return { items: await catalog.byIds(rows.map((r) => String(r.provider))) };
}
async function save(user, providerId) {
  if (!(await catalog.byIds([providerId])).length) fail(404, 'Provider not found.', 'NOT_FOUND');
  await M.SavedProvider.updateOne({ customer: user._id, provider: providerId }, {}, { upsert: true });
}
const unsave = (user, providerId) => M.SavedProvider.deleteOne({ customer: user._id, provider: providerId });

async function contact(data) {
  const reference = `SUP-${await M.Counter.next('contact')}`;
  await M.ContactMessage.create({ ...data, reference });
  await notifyAdmins(`New contact message ${reference}`, 'system');
  return { reference };
}
async function subscribe({ email }) {
  if (await M.Subscriber.exists({ email })) fail(409, 'That email is already subscribed.', 'ALREADY_SUBSCRIBED');
  await M.Subscriber.create({ email });
}

module.exports = {
  notifications, markRead, markAllRead, removeNotification, addComplaint, complaints, updateComplaint,
  saved, save, unsave, contact, subscribe,
};
