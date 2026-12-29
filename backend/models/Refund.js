const { define, ref, str } = require('./base');
const { REFUND_STATUS } = require('../utils/constants');

module.exports = define(
  'Refund',
  {
    payment: ref('Payment', { required: true, unique: true }),
    booking: ref('Booking', { required: true }),
    customer: ref('User', { required: true }),
    reason: str(500, { default: '' }),
    status: { type: String, enum: REFUND_STATUS, default: 'Requested' },
    decidedBy: ref('User'),
    decidedAt: Date,
    note: str(500, { default: '' }),
  },
  [[{ status: 1, createdAt: -1 }], [{ customer: 1 }]],
);
