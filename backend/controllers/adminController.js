const admin = require('../services/adminService');
const payments = require('../services/paymentService');
const reviews = require('../services/reviewService');
const support = require('../services/supportService');

module.exports = {
  overview: async (req, res) => res.json(await admin.overview()),
  users: async (req, res) => res.json(await admin.users(req.valid.query)),
  user: async (req, res) => res.json(await admin.user(req.valid.params.id)),
  setUserStatus: async (req, res) => res.json(await admin.setSuspended(req.valid.params.id, req.valid.body.suspended)),
  providers: async (req, res) => res.json(await admin.providers(req.valid.query)),
  setProviderStatus: async (req, res) => res.json(await admin.setProviderStatus(req.valid.params.id, req.valid.body)),
  categories: async (req, res) => res.json(await admin.categories()),
  addCategory: async (req, res) => res.status(201).json(await admin.addCategory(req.valid.body)),
  updateCategory: async (req, res) => res.json(await admin.updateCategory(req.valid.params.id, req.valid.body)),
  deleteCategory: async (req, res) => {
    await admin.deleteCategory(req.valid.params.id);
    res.status(204).end();
  },
  decideRefund: async (req, res) => res.json(await payments.decideRefund(req.user, req.valid.params.id, req.valid.body)),
  payouts: async (req, res) => res.json(await admin.payouts(req.valid.query)),
  decidePayout: async (req, res) => res.json(await admin.decidePayout(req.user, req.valid.params.id, req.valid.body.status)),
  updateComplaint: async (req, res) => res.json(await support.updateComplaint(req.valid.params.id, req.valid.body)),
  reviews: async (req, res) => res.json(await reviews.moderationList(req.valid.query)),
  setVisibility: async (req, res) => res.json(await reviews.setHidden(req.valid.params.id, req.valid.body.hidden)),
  report: async (req, res) => res.json(await admin.report(req.valid.query)),
  reportCsv: async (req, res) => {
    // The byte-order mark lets Excel read Urdu and other non-English text correctly.
    res.type('text/csv; charset=utf-8').attachment('bookings.csv').send(`\uFEFF${await admin.reportCsv(req.valid.query)}`);
  },
  contactMessages: async (req, res) => res.json(await admin.contactMessages(req.valid.query)),
};
