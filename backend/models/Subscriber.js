const { define, str } = require('./base');

module.exports = define('Subscriber', { email: str(254, { required: true, unique: true, lowercase: true }) });
