const { z } = require('zod');
const c = require('./common');
const C = require('../utils/constants');
const { isDate } = require('../utils/time');

const id = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid identifier.');
const date = z.string().refine(isDate, 'Enter a valid date (YYYY-MM-DD).');
const slot = z.enum(C.SLOTS, { error: 'Choose a valid time slot.' });
const text = (min, max, message) => z.string().trim().min(min, message).max(max);
const price = z.coerce.number().int().min(C.MIN_PRICE, `Enter a price of at least Rs ${C.MIN_PRICE}.`).max(1000000);
const q = z.string().trim().max(100).optional();
const bool = z.enum(['true', 'false']).transform((v) => v === 'true').optional();
const num = (max) => z.coerce.number().min(0).max(max).optional();
const oneOf = (values) => z.enum(values).optional();
const paging = { page: z.coerce.number().int().min(1).max(10000).optional(), limit: z.coerce.number().int().min(1).max(100).optional() };
// Query strings: unknown parameters are ignored, and empty ones ("?city=") mean "no filter".
const query = (shape) =>
  z.preprocess((o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => v !== '')), z.object({ ...paging, ...shape }));
const body = (shape) => z.object(shape).strict();
const some = (shape) => body(shape).partial().refine((d) => Object.keys(d).length > 0, 'Nothing to update.');

const bookingFilters = { q, status: oneOf(C.BOOKING_STATUS), category: z.string().max(50).optional(), from: date.optional(), to: date.optional() };
const service = { name: text(3, 80, 'Enter a service name.'), price, minutes: z.coerce.number().int().min(C.MIN_SERVICE_MINUTES).max(600), active: z.boolean().optional() };
const category = { name: z.string().trim().min(3, 'Enter a category name.').max(50).regex(/^[^<>"'`]+$/, 'Remove quotes and angle brackets.'), icon: z.string().regex(/^[a-z0-9-]{1,40}$/).optional(), description: z.string().trim().max(200).optional() };

module.exports = {
  idParam: z.object({ id }),
  search: query({
    q, category: z.string().max(50).optional(), city: oneOf(C.CITIES), neighbourhood: z.string().max(60).optional(),
    minRating: num(5), maxPrice: num(10000000), minExp: num(50), available: bool,
    sort: oneOf(['rating', 'rel', 'reviews', 'low', 'high', 'exp']),
  }),
  suggest: query({ q }),
  compare: query({
    ids: z.string().transform((s) => [...new Set(s.split(','))]).pipe(z.array(id).min(1).max(3, 'You can compare up to 3 professionals.')),
  }),
  slots: query({ date }),
  page: query({}),

  createBooking: body({
    providerId: id, serviceId: id, date, slot,
    address: text(5, 200, 'Enter your address.'), problem: text(5, 1000, 'Describe the problem.'),
    method: z.enum(C.PAYMENT_METHODS),
  }),
  bookingList: query(bookingFilters),
  bookingStatus: body({ status: z.enum(C.BOOKING_STATUS), reason: z.string().trim().max(200).optional() }),
  reschedule: body({ date, slot: slot.optional() }),
  pay: body({ simulateFailure: z.boolean().optional() }),
  paymentList: query({ status: oneOf(C.PAYMENT_STATUS) }),
  refundRequest: body({ bookingId: id, reason: z.string().trim().max(500).optional() }),
  refundList: query({ status: oneOf(C.REFUND_STATUS) }),
  refundDecision: body({ decision: z.enum(['Refunded', 'Rejected']), note: z.string().trim().max(500).optional() }),

  review: body({
    bookingId: id, stars: z.number().int().min(1).max(5), work: z.number().int().min(1).max(5),
    punct: z.number().int().min(1).max(5), comm: z.number().int().min(1).max(5), value: z.number().int().min(1).max(5),
    text: z.string().trim().max(1000).optional(),
  }),
  complaint: body({
    bookingId: z.union([id, z.literal('')]).optional(), type: z.enum(C.COMPLAINT_TYPES),
    description: text(10, 2000, 'Describe the problem in at least 10 characters.'),
  }),
  complaintList: query({ q, status: oneOf(C.COMPLAINT_STATUS), priority: oneOf(C.PRIORITIES) }),
  complaintUpdate: some({ status: z.enum(C.COMPLAINT_STATUS), priority: z.enum(C.PRIORITIES), adminNote: z.string().trim().max(1000) }),
  contact: body({ name: c.name, email: c.email, message: text(10, 2000, 'Enter a message of at least 10 characters.') }),
  subscribe: body({ email: c.email }),

  providerProfile: some({
    basePrice: price, bio: z.string().trim().max(1000), neighbourhood: z.string().max(60),
    skills: z.array(z.string().trim().min(2).max(40)).max(10), experienceYears: z.coerce.number().int().min(0).max(50),
    availableNow: z.boolean(),
  }),
  service: body(service),
  serviceUpdate: some(service),
  availability: body({
    days: z.array(z.number().int().min(0).max(6)).max(7), start: slot, end: slot,
    maxPerDay: z.number().int().min(1).max(5), offDates: z.array(date).max(200),
  }).refine((d) => d.end >= d.start, { path: ['end'], message: 'End time must not be before start time.' }),

  userList: query({ q, role: oneOf(C.ROLES), suspended: bool }),
  userStatus: body({ suspended: z.boolean() }),
  providerList: query({ q, status: oneOf(C.PROVIDER_STATUS), city: oneOf(C.CITIES) }),
  providerStatus: body({ status: z.enum(['Approved', 'Rejected', 'Info Requested']), reason: z.string().trim().max(200).optional() }),
  category: body(category),
  categoryUpdate: some({ ...category, active: z.boolean() }),
  payoutList: query({ status: oneOf(C.PAYOUT_STATUS) }),
  payoutDecision: body({ status: z.enum(['Approved', 'Rejected']) }),
  reviewList: query({ q, hidden: bool, reported: bool }),
  visibility: body({ hidden: z.boolean() }),
  report: query(bookingFilters),
};
