const router = require('express').Router();
const c = require('../controllers/authController');
const validate = require('../middleware/validate');
const { requireAuth } = require('../middleware/auth');
const { loginLimiter, authLimiter } = require('../middleware/rateLimit');
const s = require('../validators/auth');

router.post('/register', authLimiter, validate(s.register), c.register);
router.post('/register-provider', authLimiter, validate(s.registerProvider), c.registerProvider);
router.post('/login', loginLimiter, validate(s.login), c.login);
router.post('/forgot-password', authLimiter, validate(s.forgotPassword), c.forgotPassword);
router.post('/reset-password', authLimiter, validate(s.resetPassword), c.resetPassword);

router.post('/logout', requireAuth, c.logout);
router.get('/me', requireAuth, c.me);
router.patch('/me', requireAuth, validate(s.updateMe), c.updateMe);
router.patch('/password', loginLimiter, requireAuth, validate(s.changePassword), c.changePassword);

module.exports = router;
