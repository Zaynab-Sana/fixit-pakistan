const auth = require('../services/authService');
const tokens = require('../services/tokenService');

const signedIn = async (res, status, user) => {
  tokens.setSession(res, user);
  res.status(status).json(await auth.describe(user));
};

module.exports = {
  register: async (req, res) => signedIn(res, 201, await auth.registerCustomer(req.valid.body)),
  registerProvider: async (req, res) => signedIn(res, 201, await auth.registerProvider(req.valid.body)),
  login: async (req, res) => signedIn(res, 200, await auth.login(req.valid.body)),
  me: async (req, res) => res.json(await auth.describe(req.user)),
  updateMe: async (req, res) => res.json(await auth.updateMe(req.user, req.valid.body)),
  changePassword: async (req, res) => signedIn(res, 200, await auth.changePassword(req.user._id, req.valid.body)),
  logout: async (req, res) => {
    await auth.endSessions(req.user._id);
    tokens.clearSession(res);
    res.status(204).end();
  },
  forgotPassword: async (req, res) => {
    await auth.forgotPassword(req.valid.body.email);
    res.json({ message: 'If that email is registered, a reset link has been created.' });
  },
  resetPassword: async (req, res) => {
    await auth.resetPassword(req.valid.body);
    tokens.clearSession(res);
    res.json({ message: 'Password changed. Please sign in.' });
  },
};
