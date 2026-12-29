const env = require('../config/env');
const HttpError = require('../utils/httpError');

const notFound = (req, res, next) => next(new HttpError(404, 'That API endpoint does not exist.', 'NOT_FOUND'));

// Express recognises an error handler by its four arguments.
function errorHandler(err, req, res, next) {
  let { status = 500, code = 'SERVER_ERROR', message, fields } = err;
  if (err.type === 'entity.parse.failed') [status, code, message] = [400, 'BAD_JSON', 'The request body is not valid JSON.'];
  else if (err.type === 'entity.too.large') [status, code, message] = [413, 'TOO_LARGE', 'The request is too large.'];
  else if (err.name === 'ValidationError') {
    fields = Object.fromEntries(Object.entries(err.errors).map(([k, v]) => [k, v.message]));
    [status, code, message] = [400, 'VALIDATION_ERROR', Object.values(fields)[0]];
  } else if (err.name === 'CastError') [status, code, message] = [400, 'BAD_ID', 'Invalid identifier.'];
  else if (err.code === 11000) [status, code, message] = [409, 'DUPLICATE', 'That record already exists.'];

  if (status >= 500) {
    if (!env.isTest || process.env.DEBUG_ERRORS) console.error(err);
    message = 'Something went wrong on the server.';
    code = 'SERVER_ERROR';
  }
  if (res.headersSent) return next(err);
  return res.status(status).json({ error: { code, message, fields } });
}

module.exports = { notFound, errorHandler };
