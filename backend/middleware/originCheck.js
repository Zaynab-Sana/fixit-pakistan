const env = require('../config/env');
const HttpError = require('../utils/httpError');

// CSRF defence on top of the SameSite=Strict cookie: browsers always send Origin on
// cross-site writes. Tools such as Postman send none and are allowed.
module.exports = (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const { origin } = req.headers;
  const sameHost = origin === `${req.protocol}://${req.get('host')}`;
  if (origin && !sameHost && !env.allowedOrigins.includes(origin)) {
    return next(new HttpError(403, 'Requests from this origin are not allowed.', 'BAD_ORIGIN'));
  }
  return next();
};
