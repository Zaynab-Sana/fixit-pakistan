const { define, ref, money } = require('./base');
const { PAYOUT_STATUS } = require('../utils/constants');

module.exports = define(
  'PayoutRequest',
  {
    number: { type: String, required: true, unique: true },
    provider: ref('ProviderProfile', { required: true }),
    amount: money(1, { required: true }),
    status: { type: String, enum: PAYOUT_STATUS, default: 'Requested' },
    decidedBy: ref('User'),
    decidedAt: Date,
  },
  [
    [{ provider: 1 }, { unique: true, partialFilterExpression: { status: 'Requested' } }],
    [{ provider: 1, status: 1, createdAt: -1 }],
  ],
);
