const { define, ref, str } = require('./base');
const C = require('../utils/constants');

module.exports = define(
  'Complaint',
  {
    number: { type: String, required: true, unique: true },
    customer: ref('User', { required: true }),
    booking: ref('Booking'),
    type: { type: String, enum: C.COMPLAINT_TYPES, required: true },
    description: str(2000, { required: true, minlength: 10 }),
    status: { type: String, enum: C.COMPLAINT_STATUS, default: 'Open' },
    priority: { type: String, enum: C.PRIORITIES, default: 'Normal' },
    adminNote: str(1000, { default: '' }),
  },
  [[{ customer: 1, createdAt: -1 }], [{ status: 1, priority: 1 }]],
);
