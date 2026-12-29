const { define, ref, str, money } = require('./base');
const { MIN_PRICE, MIN_SERVICE_MINUTES } = require('../utils/constants');

module.exports = define(
  'Service',
  {
    provider: ref('ProviderProfile', { required: true }),
    name: str(80, { required: true, minlength: 3 }),
    price: money(MIN_PRICE, { required: true }),
    minutes: { type: Number, required: true, min: MIN_SERVICE_MINUTES, max: 600 },
    active: { type: Boolean, default: true },
    deleted: { type: Boolean, default: false }, // kept so old bookings still resolve
  },
  [[{ provider: 1, active: 1 }]],
);
