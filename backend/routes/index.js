const router = require('express').Router();
const mongoose = require('mongoose');

router.get('/health', (req, res) => {
  const up = mongoose.connection.readyState === 1;
  res.status(up ? 200 : 503).json({ status: up ? 'ok' : 'degraded', database: up ? 'connected' : 'disconnected' });
});
router.use('/auth', require('./auth'));
router.use('/provider', require('./provider'));
router.use('/admin', require('./admin'));
router.use(require('./public'));
router.use(require('./account'));

module.exports = router;
