const router = require('express').Router();
const c = require('../controllers/accountController');
const p = require('../controllers/providerController');
const validate = require('../middleware/validate');
const { requireAuth, requireRole, requireApprovedProvider } = require('../middleware/auth');
const s = require('../validators/api');

const id = validate(s.idParam, 'params');
const q = (schema) => validate(schema, 'query');
// Guards are listed per route so that unknown addresses still answer 404.
const any = [requireAuth];
const customer = [requireAuth, requireRole('customer')];
const vendor = [requireAuth, requireApprovedProvider];
const only = (...roles) => [requireAuth, requireRole(...roles)];

router.post('/bookings', customer, validate(s.createBooking), c.createBooking);
router.get('/bookings', any, q(s.bookingList), c.bookings);
router.get('/bookings/:id', any, id, c.booking);
router.get('/bookings/:id/receipt', any, id, c.receipt);
router.patch('/bookings/:id/status', any, id, validate(s.bookingStatus), c.setStatus);
router.patch('/bookings/:id/reschedule', customer, id, validate(s.reschedule), c.reschedule);
router.post('/bookings/:id/payments', customer, id, validate(s.pay), c.pay);
router.post('/bookings/:id/cash-collected', vendor, id, p.cashCollected);

router.get('/payments', any, q(s.paymentList), c.payments);
router.post('/refunds', customer, validate(s.refundRequest), c.requestRefund);
router.get('/refunds', only('customer', 'admin'), q(s.refundList), c.refunds);

router.post('/reviews', customer, validate(s.review), c.createReview);
router.get('/reviews/mine', only('customer', 'provider'), q(s.page), c.myReviews);
router.post('/reviews/:id/report', vendor, id, c.reportReview);

router.get('/saved', customer, c.saved);
router.put('/saved/:id', customer, id, c.save);
router.delete('/saved/:id', customer, id, c.unsave);

router.get('/notifications', any, q(s.page), c.notifications);
router.patch('/notifications/read-all', any, c.markAllRead);
router.patch('/notifications/:id/read', any, id, c.markRead);
router.delete('/notifications/:id', any, id, c.removeNotification);

router.post('/complaints', customer, validate(s.complaint), c.createComplaint);
router.get('/complaints', only('customer', 'admin'), q(s.complaintList), c.complaints);

module.exports = router;
