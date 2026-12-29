const { define, ref, str } = require('./base');

const score = (required = false) => ({
  type: Number, min: 1, max: 5, required,
  validate: { validator: (v) => v == null || Number.isInteger(v), message: '{PATH} must be a whole number' },
});

module.exports = define(
  'Review',
  {
    booking: ref('Booking'), // empty only for seeded demo reviews
    customer: ref('User'),
    customerName: str(80, { required: true }),
    provider: ref('ProviderProfile', { required: true }),
    stars: score(true),
    work: score(),
    punct: score(),
    comm: score(),
    value: score(),
    text: str(1000, { default: '' }),
    hidden: { type: Boolean, default: false },
    reported: { type: Boolean, default: false },
  },
  [
    [{ booking: 1 }, { unique: true, partialFilterExpression: { booking: { $type: 'objectId' } } }],
    [{ provider: 1, hidden: 1, createdAt: -1 }],
    [{ customer: 1 }],
  ],
);
