const catalog = require('../services/catalogService');
const reviews = require('../services/reviewService');
const bookings = require('../services/bookingService');
const support = require('../services/supportService');
const C = require('../utils/constants');

module.exports = {
  meta: (req, res) => res.json({ cities: C.CITIES, neighbourhoods: C.HOODS, slots: C.SLOTS, paymentMethods: C.PAYMENT_METHODS, complaintTypes: C.COMPLAINT_TYPES }),
  categories: async (req, res) => res.json(await catalog.categories()),
  stats: async (req, res) => res.json(await catalog.stats()),
  search: async (req, res) => res.json(await catalog.search(req.valid.query)),
  suggest: async (req, res) => res.json(await catalog.suggest(req.valid.query.q)),
  compare: async (req, res) => res.json({ items: await catalog.byIds(req.valid.query.ids) }),
  provider: async (req, res) => res.json(await catalog.detail(req.valid.params.id)),
  providerReviews: async (req, res) => res.json(await reviews.forProvider(req.valid.params.id, req.valid.query)),
  slots: async (req, res) => res.json(await bookings.slots(req.valid.params.id, req.valid.query.date)),
  contact: async (req, res) => res.status(201).json(await support.contact(req.valid.body)),
  subscribe: async (req, res) => {
    await support.subscribe(req.valid.body);
    res.status(201).json({ message: 'Subscribed (demo). No email was sent.' });
  },
};
