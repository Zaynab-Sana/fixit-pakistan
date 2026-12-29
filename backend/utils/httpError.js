class HttpError extends Error {
  constructor(status, message, code = 'ERROR', fields = undefined) {
    super(message);
    Object.assign(this, { status, code, fields, expose: true });
  }
}
module.exports = HttpError;
