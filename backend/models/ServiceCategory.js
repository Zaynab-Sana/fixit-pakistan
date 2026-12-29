const { define, str } = require('./base');

module.exports = define(
  'ServiceCategory',
  {
    name: str(50, { required: true, minlength: 3, match: /^[^<>"'`]+$/ }),
    icon: str(40, { default: 'tools' }),
    description: str(200, { default: 'Custom category' }),
    active: { type: Boolean, default: true },
    builtIn: { type: Boolean, default: false },
  },
  [[{ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } }]],
);
