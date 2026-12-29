const { define, str } = require('./base');
const { ROLES, CITIES } = require('../utils/constants');

// The only shape of a user that ever leaves the API.
function toPublic() {
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    role: this.role,
    phone: this.phone,
    city: this.city || null,
    suspended: this.suspended,
    createdAt: this.createdAt,
  };
}

const fields = {
  name: str(80, { required: true, minlength: 2 }),
  email: str(254, { required: true, unique: true, lowercase: true }),
  passwordHash: { type: String, required: true, select: false },
  role: { type: String, enum: ROLES, required: true, immutable: true },
  phone: str(20, { default: '' }),
  city: { type: String, enum: CITIES },
  suspended: { type: Boolean, default: false },
  tokenVersion: { type: Number, default: 0 },
  resetTokenHash: { type: String, select: false },
  resetExpires: { type: Date, select: false },
};

module.exports = define('User', fields, [], { methods: { toPublic } });
