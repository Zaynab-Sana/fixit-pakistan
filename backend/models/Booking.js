const { define, ref, str, money } = require('./base');
const C = require('../utils/constants');

module.exports = define(
  'Booking',
  {
    number: { type: String, required: true, unique: true },
    customer: ref('User', { required: true }),
    provider: ref('ProviderProfile', { required: true }),
    service: ref('Service'),
    // Snapshots: later edits to a service or profile must not rewrite history.
    serviceName: str(80, { required: true }),
    categoryName: str(50, { required: true }),
    providerName: str(80, { required: true }),
    customerName: str(80, { required: true }),
    price: money(0, { required: true, immutable: true }),
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    slot: { type: String, required: true, enum: C.SLOTS },
    address: str(200, { required: true }),
    problem: str(1000, { required: true }),
    method: { type: String, required: true, enum: C.PAYMENT_METHODS },
    paymentStatus: { type: String, enum: C.BOOKING_PAYMENT_STATUS, default: 'Unpaid' },
    status: { type: String, enum: C.BOOKING_STATUS, default: 'Pending' },
    holdsSlot: { type: Boolean, default: true }, // false once cancelled
    history: [{ _id: false, status: String, by: ref('User'), at: { type: Date, default: Date.now } }],
  },
  [
    [{ provider: 1, date: 1, slot: 1 }, { unique: true, partialFilterExpression: { holdsSlot: true } }],
    [{ customer: 1, date: -1 }],
    [{ provider: 1, status: 1 }],
  ],
);
