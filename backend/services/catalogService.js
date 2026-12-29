const mongoose = require('mongoose');
const { ProviderProfile, ServiceCategory, Service, Review, User, Booking } = require('../models');
const { found } = require('../utils/common');
const { norm, escapeRegex } = require('../utils/text');

const exact = (s) => new RegExp(`^${escapeRegex(s)}$`, 'i');

// Public listings: approved, category active, and the login (if any) not suspended.
async function visibleStages(filter = {}) {
  const active = await ServiceCategory.find({ active: true }, '_id');
  const match = { status: 'Approved', ...filter };
  match.$and = [...(match.$and || []), { category: { $in: active.map((c) => c._id) } }];
  return [
    { $match: match },
    { $lookup: { from: User.collection.name, localField: 'user', foreignField: '_id', as: 'login', pipeline: [{ $project: { suspended: 1 } }] } },
    { $match: { 'login.suspended': { $ne: true } } },
    { $lookup: { from: ServiceCategory.collection.name, localField: 'category', foreignField: '_id', as: 'cat' } },
    { $set: { categoryName: { $first: '$cat.name' }, categoryIcon: { $first: '$cat.icon' } } },
  ];
}

const card = (p) => ({
  id: String(p._id), name: p.displayName, category: p.categoryName, categoryIcon: p.categoryIcon,
  city: p.city, neighbourhood: p.neighbourhood, price: p.basePrice, experienceYears: p.experienceYears,
  skills: p.skills, bio: p.bio, availableNow: p.availableNow, status: p.status,
  rating: p.ratingAvg, reviewCount: p.ratingCount, subRatings: p.subRatings, isDemo: p.isDemo,
});

const SORTS = {
  rating: { ratingAvg: -1, ratingCount: -1 }, // MongoDB puts "no rating" (null) last when descending
  reviews: { ratingCount: -1 },
  low: { basePrice: 1 },
  high: { basePrice: -1 },
  exp: { experienceYears: -1 },
  rel: { score: -1, ratingAvg: -1 },
};

async function search(f = {}) {
  const { page = 1, limit = 8, sort = 'rating' } = f;
  const filter = {};
  if (f.category) {
    const c = await ServiceCategory.findOne({ name: exact(f.category) });
    filter.$and = [{ category: c?._id ?? null }];
  }
  if (f.city) filter.city = f.city;
  if (f.neighbourhood) filter.neighbourhood = f.neighbourhood;
  if (f.minRating) filter.ratingAvg = { $gte: f.minRating };
  if (f.maxPrice) filter.basePrice = { $lte: f.maxPrice };
  if (f.minExp) filter.experienceYears = { $gte: f.minExp };
  if (f.available) filter.availableNow = true;
  const tokens = norm(f.q).split(' ').filter(Boolean).slice(0, 8);
  // Every word must match somewhere (partial words allowed), as in the original search.
  if (tokens.length) filter.$and = [...(filter.$and || []), ...tokens.map((t) => ({ searchText: { $regex: escapeRegex(t) } }))];

  const has = (field, t, yes, no) => ({ $cond: [{ $gte: [{ $indexOfCP: [{ $toLower: field }, t] }, 0] }, yes, no] });
  const score = { $add: [0, ...tokens.flatMap((t) => [has('$displayName', t, 3, 0), has('$categoryName', t, 2, 1)])] };

  const [result] = await ProviderProfile.aggregate([
    ...(await visibleStages(filter)),
    { $set: { score } },
    {
      $facet: {
        items: [{ $sort: { ...SORTS[sort], _id: 1 } }, { $skip: (page - 1) * limit }, { $limit: limit }],
        count: [{ $count: 'n' }],
      },
    },
  ]);
  const total = result.count[0]?.n || 0;
  return { items: result.items.map(card), total, page, pages: Math.ceil(total / limit) };
}

async function byIds(ids) {
  const docs = await ProviderProfile.aggregate(await visibleStages({ _id: { $in: ids.map((i) => new mongoose.Types.ObjectId(i)) } }));
  const map = new Map(docs.map((d) => [String(d._id), card(d)]));
  return ids.map((i) => map.get(String(i))).filter(Boolean); // keeps the requested order
}

async function suggest(q) {
  const t = norm(q);
  const docs = await ProviderProfile.aggregate([...(await visibleStages()), { $project: { displayName: 1, categoryName: 1, skills: 1 } }]);
  const all = new Set(docs.flatMap((p) => [p.displayName, p.categoryName, ...(p.skills || [])]));
  return { items: [...all].filter((x) => norm(x).includes(t)).sort().slice(0, 20) };
}

async function distribution(providerId) {
  const rows = await Review.aggregate([{ $match: { provider: providerId, hidden: false } }, { $group: { _id: '$stars', n: { $sum: 1 } } }]);
  const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const r of rows) dist[r._id] = r.n;
  return dist;
}

async function detail(id) {
  const [provider] = await byIds([id]);
  found(provider, 'Provider');
  const _id = new mongoose.Types.ObjectId(id);
  const services = await Service.find({ provider: _id, active: true, deleted: false }).sort({ createdAt: 1, _id: 1 });
  return {
    provider,
    services: services.map((s) => ({ id: s.id, name: s.name, price: s.price, minutes: s.minutes })),
    distribution: await distribution(_id),
  };
}

async function categories() {
  const cats = await ServiceCategory.find({ active: true }).sort({ createdAt: 1, _id: 1 });
  const counts = await ProviderProfile.aggregate([...(await visibleStages()), { $group: { _id: '$category', n: { $sum: 1 } } }]);
  const n = new Map(counts.map((c) => [String(c._id), c.n]));
  return { items: cats.map((c) => ({ id: c.id, name: c.name, icon: c.icon, description: c.description, providers: n.get(c.id) || 0 })) };
}

async function stats() {
  const [s] = await ProviderProfile.aggregate([
    ...(await visibleStages()),
    { $group: { _id: null, providers: { $sum: 1 }, sum: { $sum: '$ratingSum' }, reviews: { $sum: '$ratingCount' } } },
  ]);
  const cities = await ProviderProfile.aggregate([...(await visibleStages()), { $group: { _id: '$city', n: { $sum: 1 } } }]);
  return {
    providers: s?.providers || 0,
    averageRating: s?.reviews ? s.sum / s.reviews : null,
    bookings: await Booking.countDocuments(),
    providersByCity: Object.fromEntries(cities.map((c) => [c._id, c.n])),
  };
}

module.exports = { search, byIds, suggest, detail, categories, stats, distribution };
