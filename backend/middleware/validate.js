const HttpError = require('../utils/httpError');

// Parses a request part with a zod schema; controllers read only the parsed result.
const validate = (schema, part = 'body') => (req, res, next) => {
  const result = schema.safeParse(req[part] ?? {});
  if (!result.success) {
    const fields = {};
    for (const issue of result.error.issues) fields[issue.path.join('.') || '_'] ??= issue.message;
    return next(new HttpError(400, Object.values(fields)[0], 'VALIDATION_ERROR', fields));
  }
  req.valid = { ...req.valid, [part]: result.data };
  return next();
};
module.exports = validate;
