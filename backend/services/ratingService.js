const { Review, ProviderProfile } = require('../models');

// Rule: average = sum of overall stars of PUBLISHED reviews / number of published reviews.
async function recompute(providerId, session = null) {
  const [r] = await Review.aggregate([
    { $match: { provider: providerId, hidden: false } },
    {
      $group: {
        _id: null, count: { $sum: 1 }, sum: { $sum: '$stars' },
        work: { $avg: '$work' }, punct: { $avg: '$punct' }, comm: { $avg: '$comm' }, value: { $avg: '$value' },
      },
    },
  ]).session(session);
  await ProviderProfile.updateOne(
    { _id: providerId },
    {
      ratingCount: r?.count || 0,
      ratingSum: r?.sum || 0,
      ratingAvg: r ? r.sum / r.count : null,
      subRatings: { work: r?.work ?? null, punct: r?.punct ?? null, comm: r?.comm ?? null, value: r?.value ?? null },
    },
    { session },
  );
}
module.exports = { recompute };
