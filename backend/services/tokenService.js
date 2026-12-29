const jwt = require('jsonwebtoken');
const env = require('../config/env');

const COOKIE = 'fixit_token';
const base = { httpOnly: true, sameSite: 'strict', secure: env.isProd, path: '/' };

function setSession(res, user) {
  const token = jwt.sign({ sub: String(user._id), v: user.tokenVersion }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: Math.round(env.JWT_EXPIRES_HOURS * 3600),
  });
  res.cookie(COOKIE, token, { ...base, maxAge: env.JWT_EXPIRES_HOURS * 3600 * 1000 });
}
const clearSession = (res) => res.clearCookie(COOKIE, base);
const verify = (token) => jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });

module.exports = { COOKIE, setSession, clearSession, verify };
