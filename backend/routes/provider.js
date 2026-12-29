const router = require('express').Router();
const c = require('../controllers/providerController');
const validate = require('../middleware/validate');
const { requireAuth, requireRole, requireApprovedProvider } = require('../middleware/auth');
const s = require('../validators/api');

const id = validate(s.idParam, 'params');
router.use(requireAuth, requireRole('provider'));

// A pending or rejected provider may see and correct the application.
router.get('/profile', c.profile);
router.patch('/profile', validate(s.providerProfile), c.updateProfile);
router.post('/resubmit', c.resubmit);

router.use(requireApprovedProvider);
router.get('/services', c.services);
router.post('/services', validate(s.service), c.addService);
router.patch('/services/:id', id, validate(s.serviceUpdate), c.updateService);
router.delete('/services/:id', id, c.deleteService);
router.get('/availability', c.availability);
router.put('/availability', validate(s.availability), c.saveAvailability);
router.get('/calendar', c.calendar);
router.get('/earnings', c.earnings);
router.get('/payouts', validate(s.page, 'query'), c.payouts);
router.post('/payouts', c.requestPayout);

module.exports = router;
