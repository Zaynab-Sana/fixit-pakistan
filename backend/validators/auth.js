const { z } = require('zod');
const c = require('./common');
const { MIN_PRICE, HOODS } = require('../utils/constants');

const acceptTerms = z.literal(true, { error: 'Please accept the terms to continue.' });
const base = { name: c.name, email: c.email, password: c.password, city: c.city, phone: c.phone.optional(), acceptTerms };

// .strict() rejects unknown fields, so a client cannot send "role", "status" and so on.
const register = z.object(base).strict();

const registerProvider = z
  .object({
    ...base,
    category: z.string().trim().min(3).max(50),
    neighbourhood: z.string().trim().max(60).optional(),
    experienceYears: z.coerce.number().int().min(0).max(50),
    basePrice: z.coerce.number().int().min(MIN_PRICE, `Base estimate must be at least Rs ${MIN_PRICE}.`).max(1000000),
    bio: z.string().trim().min(10, 'Describe your work in at least 10 characters.').max(1000),
  })
  .strict()
  .refine((d) => !d.neighbourhood || HOODS[d.city].includes(d.neighbourhood), {
    path: ['neighbourhood'],
    message: 'That neighbourhood is not in the chosen city.',
  });

module.exports = {
  register,
  registerProvider,
  login: z.object({ email: c.email, password: z.string().min(1).max(200) }).strict(),
  updateMe: z
    .object({ name: c.name, phone: c.phone, city: c.city })
    .partial()
    .strict()
    .refine((d) => Object.keys(d).length > 0, 'Nothing to update.'),
  changePassword: z.object({ currentPassword: z.string().min(1).max(200), newPassword: c.password }).strict(),
  forgotPassword: z.object({ email: c.email }).strict(),
  resetPassword: z.object({ token: z.string().regex(/^[a-f0-9]{64}$/, 'Invalid reset link.'), password: c.password }).strict(),
};
