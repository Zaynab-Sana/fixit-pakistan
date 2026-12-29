const { Schema, model } = require('mongoose');
const { SLOTS } = require('../utils/constants');

const schema = new Schema(
  {
    provider: { type: Schema.Types.ObjectId, ref: 'ProviderProfile', required: true, unique: true },
    days: { type: [{ type: Number, min: 0, max: 6 }], default: [1, 2, 3, 4, 5, 6] },
    start: { type: String, enum: SLOTS, default: '09:00' },
    end: { type: String, enum: SLOTS, default: '17:00' },
    maxPerDay: { type: Number, min: 1, max: 5, default: 4 },
    offDates: [{ type: String, match: /^\d{4}-\d{2}-\d{2}$/ }],
    // Bumped inside the booking transaction so concurrent bookings are serialised.
    revision: { type: Number, default: 0 },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false },
);

schema.pre('validate', function checkHours() {
  if (this.end < this.start) this.invalidate('end', 'End time must not be before start time');
});

module.exports = model('Availability', schema);
