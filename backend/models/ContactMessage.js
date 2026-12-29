const { define, str } = require('./base');

module.exports = define('ContactMessage', {
  reference: { type: String, required: true, unique: true },
  name: str(80, { required: true, minlength: 2 }),
  email: str(254, { required: true, lowercase: true }),
  message: str(2000, { required: true, minlength: 10 }),
});
