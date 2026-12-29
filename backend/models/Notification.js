const { define, ref, str } = require('./base');
const { NOTIFICATION_TYPES } = require('../utils/constants');

module.exports = define(
  'Notification',
  {
    user: ref('User', { required: true }),
    message: str(300, { required: true }),
    type: { type: String, enum: NOTIFICATION_TYPES, default: 'system' },
    read: { type: Boolean, default: false },
  },
  [[{ user: 1, read: 1, createdAt: -1 }]],
);
