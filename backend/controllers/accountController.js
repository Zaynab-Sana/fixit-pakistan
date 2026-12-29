// Signed-in features: bookings, payments, refunds, reviews, saved, notifications, complaints.
const bookings = require('../services/bookingService');
const payments = require('../services/paymentService');
const reviews = require('../services/reviewService');
const support = require('../services/supportService');

const done = (res) => res.status(204).end();

module.exports = {
  createBooking: async (req, res) => {
    const booking = await bookings.create(req.user, req.valid.body);
    res.status(201).json((await bookings.decorate([booking]))[0]);
  },
  bookings: async (req, res) => res.json(await bookings.all(req.user, req.valid.query)),
  booking: async (req, res) => res.json((await bookings.decorate([await bookings.get(req.user, req.valid.params.id)]))[0]),
  receipt: async (req, res) => res.json(await bookings.receipt(req.user, req.valid.params.id)),
  setStatus: async (req, res) => {
    const booking = await bookings.setStatus(req.user, req.valid.params.id, req.valid.body);
    res.json((await bookings.decorate([booking]))[0]);
  },
  reschedule: async (req, res) => {
    const booking = await bookings.reschedule(req.user, req.valid.params.id, req.valid.body);
    res.json((await bookings.decorate([booking]))[0]);
  },

  // A declined demo payment is a recorded result, not a server error, so it also answers 201.
  pay: async (req, res) => res.status(201).json(await payments.pay(req.user, req.valid.params.id, req.valid.body)),
  payments: async (req, res) => res.json(await payments.payments(req.user, req.valid.query)),
  requestRefund: async (req, res) => {
    const refund = await payments.requestRefund(req.user, req.valid.body);
    res.status(201).json({ id: refund.id, status: refund.status });
  },
  refunds: async (req, res) => res.json(await payments.refunds(req.user, req.valid.query)),

  createReview: async (req, res) => res.status(201).json(await reviews.create(req.user, req.valid.body)),
  myReviews: async (req, res) => res.json(await reviews.mine(req.user, req.valid.query)),
  reportReview: async (req, res) => { await reviews.report(req.user, req.valid.params.id); done(res); },

  saved: async (req, res) => res.json(await support.saved(req.user)),
  save: async (req, res) => { await support.save(req.user, req.valid.params.id); done(res); },
  unsave: async (req, res) => { await support.unsave(req.user, req.valid.params.id); done(res); },

  notifications: async (req, res) => res.json(await support.notifications(req.user, req.valid.query)),
  markRead: async (req, res) => { await support.markRead(req.user, req.valid.params.id); done(res); },
  markAllRead: async (req, res) => { await support.markAllRead(req.user); done(res); },
  removeNotification: async (req, res) => { await support.removeNotification(req.user, req.valid.params.id); done(res); },

  createComplaint: async (req, res) => res.status(201).json(await support.addComplaint(req.user, req.valid.body)),
  complaints: async (req, res) => res.json(await support.complaints(req.user, req.valid.query)),
};
