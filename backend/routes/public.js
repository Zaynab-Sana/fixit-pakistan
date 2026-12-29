const router = require('express').Router();
const c = require('../controllers/publicController');
const validate = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimit');
const s = require('../validators/api');

const id = validate(s.idParam, 'params');
const q = (schema) => validate(schema, 'query');

router.get('/meta', c.meta);
router.get('/categories', c.categories);
router.get('/stats', c.stats);
router.get('/providers', q(s.search), c.search);
router.get('/providers/suggest', q(s.suggest), c.suggest);
router.get('/providers/compare', q(s.compare), c.compare);
router.get('/providers/:id', id, c.provider);
router.get('/providers/:id/reviews', id, q(s.page), c.providerReviews);
router.get('/providers/:id/slots', id, q(s.slots), c.slots);
router.post('/contact', authLimiter, validate(s.contact), c.contact);
router.post('/newsletter', authLimiter, validate(s.subscribe), c.subscribe);

module.exports = router;
