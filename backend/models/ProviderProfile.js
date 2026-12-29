const { define, ref, str, money } = require('./base');
const { CITIES, PROVIDER_STATUS, MIN_PRICE } = require('../utils/constants');

const rating = { type: Number, default: 0, min: 0 };

module.exports = define(
  'ProviderProfile',
  {
    user: ref('User'), // empty for seeded listings that have no login
    displayName: str(80, { required: true }),
    category: ref('ServiceCategory', { required: true }),
    city: { type: String, enum: CITIES, required: true },
    neighbourhood: str(60, { default: '' }),
    basePrice: money(MIN_PRICE, { required: true }),
    experienceYears: { type: Number, min: 0, max: 50, default: 0 },
    skills: [str(40)],
    bio: str(1000, { default: '' }),
    availableNow: { type: Boolean, default: true },
    status: { type: String, enum: PROVIDER_STATUS, default: 'Pending' },
    statusReason: str(300, { default: '' }),
    // Totals of PUBLISHED reviews only; recalculated by the review service.
    ratingCount: rating,
    ratingSum: rating,
    ratingAvg: { type: Number, default: null },
    subRatings: {
      work: { type: Number, default: null },
      punct: { type: Number, default: null },
      comm: { type: Number, default: null },
      value: { type: Number, default: null },
    },
    searchText: { type: String, default: '' },
  },
  [
    [{ user: 1 }, { unique: true, partialFilterExpression: { user: { $type: 'objectId' } } }],
    [{ status: 1, category: 1, city: 1 }],
    [{ status: 1, ratingAvg: -1 }],
    [{ status: 1, basePrice: 1 }],
  ],
);
