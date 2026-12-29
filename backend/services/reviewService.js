const mongoose = require('mongoose');
const M = require('../models');
const { fail, found, paginate, list, out } = require('../utils/common');
const { notify, notifyAdmins } = require('./notificationService');
const ratings = require('./ratingService');
const { escapeRegex } = require('../utils/text');

const tx = (fn) => mongoose.connection.transaction(fn);
const publicView = (r) => ({
  id: r.id, customerName: r.customerName, stars: r.stars, work: r.work, punct: r.punct, comm: r.comm,
  value: r.value, text: r.text, createdAt: r.createdAt, isDemo: r.isDemo,
});

async function create(user, { bookingId, ...data }) {
  const booking = found(await M.Booking.findOne({ _id: bookingId, customer: user._id }), 'Booking');
  if (booking.status !== 'Completed') fail(409, 'You can review a booking after it is completed.', 'NOT_COMPLETED');
  if (await M.Review.exists({ booking: booking._id })) fail(409, 'You already reviewed this booking.', 'ALREADY_REVIEWED');
  return tx(async (session) => {
    const [review] = await M.Review.create(
      [{ ...data, booking: booking._id, customer: user._id, customerName: user.name, provider: booking.provider }],
      { session },
    );
    await ratings.recompute(booking.provider, session);
    const profile = await M.ProviderProfile.findById(booking.provider).session(session);
    await notify(profile?.user, `New ${review.stars}-star review on ${booking.number}`, 'review', session);
    return out(review);
  });
}

async function forProvider(providerId, f) {
  const result = await paginate(M.Review, { provider: providerId, hidden: false }, f);
  return list(result, publicView);
}

async function mine(user, f) {
  if (user.role === 'customer') {
    const result = await paginate(M.Review, { customer: user._id }, f, { populate: { path: 'provider', select: 'displayName' } });
    return list(result, (r) => ({ ...publicView(r), hidden: r.hidden, booking: String(r.booking), providerName: r.provider?.displayName }));
  }
  const profile = await M.ProviderProfile.findOne({ user: user._id });
  const result = await paginate(M.Review, { provider: profile?._id ?? null, hidden: false }, f);
  return list(result, (r) => ({ ...publicView(r), reported: r.reported }));
}

async function report(user, id) {
  const profile = await M.ProviderProfile.findOne({ user: user._id });
  const review = found(await M.Review.findOne({ _id: id, provider: profile?._id ?? null, hidden: false }), 'Review');
  if (!review.reported) {
    review.reported = true;
    await review.save();
    await notifyAdmins('A review was reported', 'review');
  }
}

async function moderationList(f) {
  const filter = {};
  if (f.hidden !== undefined) filter.hidden = f.hidden;
  if (f.reported !== undefined) filter.reported = f.reported;
  if (f.q) {
    const rx = new RegExp(escapeRegex(f.q), 'i');
    filter.$or = [{ customerName: rx }, { text: rx }];
  }
  const result = await paginate(M.Review, filter, f, { populate: { path: 'provider', select: 'displayName' } });
  return list(result, (r) => ({ ...publicView(r), hidden: r.hidden, reported: r.reported, providerName: r.provider?.displayName }));
}

async function setHidden(id, hidden) {
  return tx(async (session) => {
    const review = found(await M.Review.findById(id).session(session), 'Review');
    review.hidden = hidden;
    review.reported = false; // the admin has now looked at it
    await review.save({ session });
    await ratings.recompute(review.provider, session);
    return { id: review.id, hidden };
  });
}

module.exports = { create, forProvider, mine, report, moderationList, setHidden };
