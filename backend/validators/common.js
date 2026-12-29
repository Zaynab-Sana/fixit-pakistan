const { z } = require('zod');
const { CITIES } = require('../utils/constants');

const name = z.string().trim().min(2, 'Enter your name.').max(80);
const email = z.string().trim().toLowerCase().max(254).email('Enter a valid email address.');
// bcrypt only reads the first 72 bytes, so longer passwords are rejected rather than silently cut.
const password = z
  .string()
  .min(8, 'Password needs at least 8 characters.')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Password is too long (72 bytes maximum).');
const phone = z.string().trim().regex(/^$|^\+?[0-9 ()-]{7,20}$/, 'Enter a valid phone number.');
const city = z.enum(CITIES, { error: 'Choose a supported city.' });

module.exports = { name, email, password, phone, city };
