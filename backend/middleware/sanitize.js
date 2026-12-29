const HttpError = require('../utils/httpError');

// Blocks MongoDB operator injection such as {"email": {"$ne": null}}.
function unsafe(value, depth = 0) {
  if (depth > 8) return true;
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(
    ([k, v]) => k.startsWith('$') || k.includes('.') || k === '__proto__' || unsafe(v, depth + 1),
  );
}
module.exports = (req, res, next) =>
  unsafe(req.body) || unsafe(req.query)
    ? next(new HttpError(400, 'Request contains forbidden characters in field names.', 'BAD_INPUT'))
    : next();
