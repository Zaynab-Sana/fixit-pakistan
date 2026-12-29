const { define, ref, money } = require('./base');
const { PAYMENT_METHODS, PAYMENT_STATUS } = require('../utils/constants');

module.exports = define(
  'Payment',
  {
    number: { type: String, required: true, unique: true },
    booking: ref('Booking', { required: true }),
    amount: money(0, { required: true }),
    method: { type: String, enum: PAYMENT_METHODS, required: true },
    status: { type: String, enum: PAYMENT_STATUS, required: true },
    gateway: { type: String, default: 'simulated' },
    gatewayRef: { type: String, default: '' },
    paidAt: Date,
  },
  [
    [{ booking: 1 }, { unique: true, partialFilterExpression: { status: 'Success' } }],
    [{ booking: 1, createdAt: -1 }],
  ],
);
