const provider = require('../services/providerService');
const payments = require('../services/paymentService');

module.exports = {
  profile: async (req, res) => res.json(await provider.profile(req.user)),
  updateProfile: async (req, res) => res.json(await provider.updateProfile(req.user, req.valid.body)),
  resubmit: async (req, res) => res.json(await provider.resubmit(req.user)),
  services: async (req, res) => res.json(await provider.services(req.provider)),
  addService: async (req, res) => res.status(201).json(await provider.addService(req.provider, req.valid.body)),
  updateService: async (req, res) => res.json(await provider.updateService(req.provider, req.valid.params.id, req.valid.body)),
  deleteService: async (req, res) => {
    await provider.deleteService(req.provider, req.valid.params.id);
    res.status(204).end();
  },
  availability: async (req, res) => res.json(await provider.availability(req.provider)),
  saveAvailability: async (req, res) => res.json(await provider.saveAvailability(req.provider, req.valid.body)),
  calendar: async (req, res) => res.json(await provider.calendar(req.provider)),
  earnings: async (req, res) => res.json(await provider.earnings(req.provider)),
  payouts: async (req, res) => res.json(await provider.payouts(req.provider, req.valid.query)),
  requestPayout: async (req, res) => res.status(201).json(await provider.requestPayout(req.provider)),
  cashCollected: async (req, res) => res.status(201).json(await payments.cashCollected(req.provider, req.valid.params.id)),
};
