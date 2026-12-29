const { rateLimit } = require('express-rate-limit');
const env = require('../config/env');

const make = (limit, minutes, extra = {}) =>
  rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.isTest && !process.env.TEST_RATE_LIMIT,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Please wait and try again.' } },
    ...extra,
  });

module.exports = {
  apiLimiter: make(env.isProd ? 600 : 3000, 15),
  loginLimiter: make(10, 15, { skipSuccessfulRequests: true }),
  authLimiter: make(env.isProd ? 20 : 200, 60), // registration, password reset, contact; relaxed for local testing
};
