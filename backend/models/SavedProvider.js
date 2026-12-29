const { define, ref } = require('./base');

module.exports = define(
  'SavedProvider',
  { customer: ref('User', { required: true }), provider: ref('ProviderProfile', { required: true }) },
  [[{ customer: 1, provider: 1 }, { unique: true }]],
);
