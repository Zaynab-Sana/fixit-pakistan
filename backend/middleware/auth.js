const { User, ProviderProfile } = require('../models');
const tokens = require('../services/tokenService');
const HttpError = require('../utils/httpError');

// The token only identifies the user. Role and account status come from the database on every request.
async function loadUser(req) {
  const token = req.cookies?.[tokens.COOKIE];
  if (!token) return null;
  let payload;
  try {
    payload = tokens.verify(token);
  } catch {
    throw new HttpError(401, 'Your session has expired. Please sign in again.', 'SESSION_EXPIRED');
  }
  const user = await User.findById(payload.sub);
  if (user?.suspended) throw new HttpError(403, 'This account is suspended.', 'SUSPENDED');
  if (!user || user.tokenVersion !== payload.v) {
    throw new HttpError(401, 'Your session has expired. Please sign in again.', 'SESSION_EXPIRED');
  }
  return user;
}

async function requireAuth(req, res, next) {
  req.user = await loadUser(req);
  if (!req.user) throw new HttpError(401, 'Please sign in.', 'UNAUTHENTICATED');
  next();
}

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user?.role)) throw new HttpError(403, 'You do not have access to this.', 'FORBIDDEN');
  next();
};

// Sets req.provider. Provider tools need admin approval.
async function requireApprovedProvider(req, res, next) {
  if (req.user?.role !== 'provider') throw new HttpError(403, 'You do not have access to this.', 'FORBIDDEN');
  req.provider = await ProviderProfile.findOne({ user: req.user._id });
  if (req.provider?.status !== 'Approved') {
    throw new HttpError(403, 'Your provider application is not approved yet.', 'PROVIDER_NOT_APPROVED');
  }
  next();
}

module.exports = { requireAuth, requireRole, requireApprovedProvider };
