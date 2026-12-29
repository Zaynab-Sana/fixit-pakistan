const { User, Notification } = require('../models');

async function notify(userId, message, type = 'system', session = null) {
  if (!userId) return; // seeded listings have no login
  await Notification.create([{ user: userId, message, type }], { session });
}
async function notifyAdmins(message, type = 'system', session = null) {
  const admins = await User.find({ role: 'admin', suspended: false }, '_id').session(session);
  if (admins.length) {
    await Notification.create(admins.map((a) => ({ user: a._id, message, type })), { session, ordered: true });
  }
}
module.exports = { notify, notifyAdmins };
