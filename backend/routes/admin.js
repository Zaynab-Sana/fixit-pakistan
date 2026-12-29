const router = require('express').Router();
const c = require('../controllers/adminController');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const s = require('../validators/api');

const id = validate(s.idParam, 'params');
const q = (schema) => validate(schema, 'query');
router.use(requireAuth, requireRole('admin'));

router.get('/overview', c.overview);
router.get('/users', q(s.userList), c.users);
router.get('/users/:id', id, c.user);
router.patch('/users/:id/status', id, validate(s.userStatus), c.setUserStatus);
router.get('/providers', q(s.providerList), c.providers);
router.patch('/providers/:id/status', id, validate(s.providerStatus), c.setProviderStatus);
router.get('/categories', c.categories);
router.post('/categories', validate(s.category), c.addCategory);
router.patch('/categories/:id', id, validate(s.categoryUpdate), c.updateCategory);
router.delete('/categories/:id', id, c.deleteCategory);
router.patch('/refunds/:id', id, validate(s.refundDecision), c.decideRefund);
router.get('/payouts', q(s.payoutList), c.payouts);
router.patch('/payouts/:id', id, validate(s.payoutDecision), c.decidePayout);
router.patch('/complaints/:id', id, validate(s.complaintUpdate), c.updateComplaint);
router.get('/reviews', q(s.reviewList), c.reviews);
router.patch('/reviews/:id/visibility', id, validate(s.visibility), c.setVisibility);
router.get('/reports/bookings', q(s.report), c.report);
router.get('/reports/bookings.csv', q(s.report), c.reportCsv);
router.get('/contact-messages', q(s.page), c.contactMessages);

module.exports = router;
