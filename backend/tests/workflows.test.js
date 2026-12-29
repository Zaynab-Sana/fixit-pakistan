const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, start } = require('./helpers');

setup('workflows');
const M = require('../models');
const { hashPassword } = require('../services/authService');
const time = require('../utils/time');

let env, guest, admin, sara, omar, ali, bilal, cat, aliId, bilalId, service, booking;
const PASS = 'Passw0rd!';
const day = (n) => time.addDays(time.today(), n);

const ok = (res, status = 200) => {
  assert.equal(res.status, status, JSON.stringify(res.body));
  return res.body;
};
const refused = (res, status, code) => {
  assert.equal(res.status, status, JSON.stringify(res.body));
  if (code) assert.equal(res.body.error.code, code);
};

async function customer(name, email) {
  const c = env.client();
  ok(await c.post('/auth/register', { name, email, password: PASS, city: 'Lahore', acceptTerms: true }), 201);
  return c;
}
async function provider(name, email, price, years, hood) {
  const c = env.client();
  const body = ok(await c.post('/auth/register-provider', {
    name, email, password: PASS, city: 'Lahore', neighbourhood: hood, category: 'Electrical',
    experienceYears: years, basePrice: price, bio: 'Wiring and fittings for homes.', acceptTerms: true,
  }), 201);
  return [c, body.provider.id];
}
const book = (who, slot, date = day(2), extra = {}) =>
  who.post('/bookings', {
    providerId: aliId, serviceId: service.id, date, slot,
    address: 'House 1, DHA Lahore', problem: 'Fan not working', method: 'Easypaisa Demo', ...extra,
  });
const status = (who, id, s) => who.patch(`/bookings/${id}/status`, { status: s });

before(async () => {
  env = await start();
  guest = env.client();
  await M.User.create({ name: 'Admin', email: 'admin@test.pk', role: 'admin', passwordHash: await hashPassword(PASS) });
  admin = env.client();
  ok(await admin.post('/auth/login', { email: 'admin@test.pk', password: PASS }));
});
after(async () => env.stop());

test('admin manages categories; others cannot', async () => {
  cat = ok(await admin.post('/admin/categories', { name: 'Electrical', icon: 'lightning-charge' }), 201);
  refused(await admin.post('/admin/categories', { name: 'electrical' }), 409);
  refused(await admin.post('/admin/categories', { name: "Bad'Name" }), 400);
  refused(await guest.get('/admin/overview'), 401);
  sara = await customer('Sara Khan', 'sara@test.pk');
  refused(await sara.get('/admin/overview'), 403);
  const extra = ok(await admin.post('/admin/categories', { name: 'Temporary' }), 201);
  ok(await admin.delete(`/admin/categories/${extra.id}`), 204);
});

test('provider approval controls listing, booking and provider tools', async () => {
  [ali, aliId] = await provider('Ali Electric', 'ali@test.pk', 1000, 8, 'DHA');
  [bilal, bilalId] = await provider('Bilal Wiring', 'bilal@test.pk', 700, 2, 'Gulberg');
  assert.equal(ok(await guest.get('/providers')).total, 0);
  refused(await ali.get('/provider/services'), 403, 'PROVIDER_NOT_APPROVED');
  refused(await guest.get(`/providers/${aliId}`), 404);
  refused(await guest.get(`/providers/${aliId}/slots?date=${day(2)}`), 409, 'NOT_BOOKABLE');

  ok(await admin.patch(`/admin/providers/${aliId}/status`, { status: 'Info Requested', reason: 'Add detail' }));
  ok(await ali.patch('/provider/profile', { skills: ['inverter', 'breaker repair'] }));
  assert.equal(ok(await ali.post('/provider/resubmit')).status, 'Pending');
  ok(await admin.patch(`/admin/providers/${aliId}/status`, { status: 'Approved' }));
  ok(await admin.patch(`/admin/providers/${bilalId}/status`, { status: 'Approved' }));
  assert.equal(ok(await guest.get('/providers')).total, 2);
  assert.equal(ok(await guest.get('/categories')).items[0].providers, 2);
});

test('service management is limited to the owner', async () => {
  service = ok(await ali.post('/provider/services', { name: 'Fan repair', price: 800, minutes: 45 }), 201);
  refused(await ali.post('/provider/services', { name: 'Cheap', price: 100, minutes: 45 }), 400);
  refused(await bilal.patch(`/provider/services/${service.id}`, { price: 900 }), 404);
  assert.equal(ok(await ali.patch(`/provider/services/${service.id}`, { price: 850 })).price, 850);
  const temp = ok(await ali.post('/provider/services', { name: 'Temp job', price: 500, minutes: 30 }), 201);
  ok(await ali.delete(`/provider/services/${temp.id}`), 204);
  assert.equal(ok(await ali.get('/provider/services')).items.length, 3);
});

test('search filters, sorts, paginates and compares', async () => {
  const names = async (qs) => ok(await guest.get(`/providers?${qs}`)).items.map((p) => p.name);
  assert.deepEqual(await names('q=INVER'), ['Ali Electric']);
  assert.deepEqual(await names('q=electri+gulberg'), ['Bilal Wiring']);
  assert.deepEqual(await names('q=.*'), []);
  assert.deepEqual(await names('neighbourhood=DHA'), ['Ali Electric']);
  assert.deepEqual(await names('maxPrice=800'), ['Bilal Wiring']);
  assert.deepEqual(await names('minExp=6'), ['Ali Electric']);
  assert.deepEqual(await names('minRating=3'), []);
  assert.deepEqual(await names('category=Electrical&city=Karachi'), []);
  assert.deepEqual(await names('category=Unknown'), []);
  assert.deepEqual(await names('sort=low'), ['Bilal Wiring', 'Ali Electric']);
  assert.deepEqual(await names('sort=high'), ['Ali Electric', 'Bilal Wiring']);
  assert.deepEqual(await names('sort=exp'), ['Ali Electric', 'Bilal Wiring']);
  assert.deepEqual(await names('sort=rel&q=bilal'), ['Bilal Wiring']);
  ok(await guest.get('/providers?sort=reviews&available=true&city='));
  const page = ok(await guest.get('/providers?limit=1&page=2&sort=low'));
  assert.deepEqual([page.total, page.pages, page.items[0].name], [2, 2, 'Ali Electric']);
  assert.equal(ok(await guest.get(`/providers/compare?ids=${bilalId},${aliId}`)).items[0].name, 'Bilal Wiring');
  refused(await guest.get(`/providers/compare?ids=${aliId},${bilalId},${'a'.repeat(24)},${'b'.repeat(24)}`), 400);
  assert.ok(ok(await guest.get('/providers/suggest?q=inv')).items.includes('inverter'));
});

test('availability drives slots, and bookings cannot conflict', async () => {
  ok(await ali.put('/provider/availability', { days: [0, 1, 2, 3, 4, 5, 6], start: '09:00', end: '17:00', maxPerDay: 4, offDates: [day(5)] }));
  refused(await ali.put('/provider/availability', { days: [1], start: '17:00', end: '09:00', maxPerDay: 4, offDates: [] }), 400);
  assert.equal(ok(await guest.get(`/providers/${aliId}/slots?date=${day(5)}`)).slots.length, 0);
  omar = await customer('Omar Test', 'omar@test.pk');

  const both = await Promise.all([book(sara, '09:00'), book(omar, '09:00')]);
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409]);
  booking = both.find((r) => r.status === 201).body;
  if (both[0].status !== 201) [sara, omar] = [omar, sara]; // "sara" is whoever won the slot
  assert.match(booking.number, /^FIX-\d{4}-1\d{3}$/);
  assert.equal(booking.price, 850);
  ok(await ali.patch(`/provider/services/${service.id}`, { price: 2000 }));
  assert.equal(ok(await sara.get(`/bookings/${booking.id}`)).price, 850, 'price snapshot');

  refused(await book(sara, '11:00', day(-1)), 409, 'SLOT_UNAVAILABLE');
  refused(await book(sara, '11:00', day(5)), 409, 'SLOT_UNAVAILABLE');
  refused(await book(sara, '11:00', day(2), { price: 1 }), 400);
  refused(await book(ali, '11:00'), 403);
});

test('daily limit holds under simultaneous requests', async () => {
  ok(await ali.put('/provider/availability', { days: [0, 1, 2, 3, 4, 5, 6], start: '09:00', end: '17:00', maxPerDay: 2, offDates: [] }));
  const results = await Promise.all(['09:00', '11:00', '13:00', '15:00'].map((s) => book(omar, s, day(8), { method: 'Cash' })));
  assert.equal(results.filter((r) => r.status === 201).length, 2, JSON.stringify(results.map((r) => r.body)));
});

test('ownership and status transitions are enforced', async () => {
  refused(await omar.get(`/bookings/${booking.id}`), 404);
  refused(await status(omar, booking.id, 'Cancelled'), 404);
  refused(await status(bilal, booking.id, 'Confirmed'), 404);
  refused(await status(sara, booking.id, 'Confirmed'), 403);
  refused(await status(ali, booking.id, 'Completed'), 409, 'BAD_TRANSITION');
  const moved = ok(await sara.patch(`/bookings/${booking.id}/reschedule`, { date: day(3) }));
  assert.equal(moved.date, day(3));
  assert.equal(ok(await status(ali, booking.id, 'Confirmed')).status, 'Confirmed');
});

test('simulated payment can fail, be retried, and cannot be charged twice', async () => {
  const failed = ok(await sara.post(`/bookings/${booking.id}/payments`, { simulateFailure: true }), 201);
  assert.equal(failed.paymentStatus, 'Failed');
  assert.equal(failed.simulated, true);
  const twice = await Promise.all([1, 2].map(() => sara.post(`/bookings/${booking.id}/payments`, {})));
  assert.deepEqual(twice.map((r) => r.status).sort(), [201, 409]);
  assert.equal(await M.Payment.countDocuments({ booking: booking.id, status: 'Success' }), 1);
  assert.equal(ok(await sara.get('/payments')).total, 2);
  assert.equal(ok(await ali.get('/payments')).total, 2);
  assert.equal(ok(await bilal.get('/payments')).total, 0);
  assert.equal(ok(await sara.get(`/bookings/${booking.id}/receipt`)).payment.status, 'Success');
});

test('earnings and payouts count only completed, paid jobs', async () => {
  assert.equal(ok(await ali.get('/provider/earnings')).available, 0);
  refused(await ali.post('/provider/payouts'), 409, 'NO_BALANCE');
  ok(await status(ali, booking.id, 'In Progress'));
  refused(await status(sara, booking.id, 'Cancelled'), 409);
  ok(await status(ali, booking.id, 'Completed'));
  assert.equal(ok(await ali.get('/provider/earnings')).available, 850);
  const results = await Promise.all([ali.post('/provider/payouts'), ali.post('/provider/payouts')]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const payout = results.find((r) => r.status === 201).body;
  assert.equal(payout.amount, 850);
  ok(await admin.patch(`/admin/payouts/${payout.id}`, { status: 'Approved' }));
  refused(await admin.patch(`/admin/payouts/${payout.id}`, { status: 'Rejected' }), 409);
  assert.equal(ok(await ali.get('/provider/earnings')).available, 0);
});

test('refund request and admin decision', async () => {
  refused(await omar.post('/refunds', { bookingId: booking.id }), 404);
  const refund = ok(await sara.post('/refunds', { bookingId: booking.id, reason: 'Fan still noisy' }), 201);
  refused(await sara.post('/refunds', { bookingId: booking.id }), 409, 'REFUND_EXISTS');
  refused(await sara.patch(`/admin/refunds/${refund.id}`, { decision: 'Refunded' }), 403);
  ok(await admin.patch(`/admin/refunds/${refund.id}`, { decision: 'Refunded' }));
  refused(await admin.patch(`/admin/refunds/${refund.id}`, { decision: 'Rejected' }), 409);
  assert.equal(ok(await sara.get(`/bookings/${booking.id}`)).paymentStatus, 'Refunded');
});

test('cancelling a paid booking requests a refund and frees the slot', async () => {
  const b = ok(await book(sara, '13:00', day(4)), 201);
  ok(await sara.post(`/bookings/${b.id}/payments`, {}), 201);
  const cancelled = ok(await status(ali, b.id, 'Cancelled'));
  assert.equal(cancelled.refundStatus, 'Requested');
  assert.ok(ok(await guest.get(`/providers/${aliId}/slots?date=${day(4)}`)).slots.includes('13:00'));
});

test('cash is recorded once, only after completion', async () => {
  const b = ok(await book(sara, '15:00', day(6), { method: 'Cash' }), 201);
  refused(await sara.post(`/bookings/${b.id}/payments`, {}), 409, 'CASH_BOOKING');
  refused(await ali.post(`/bookings/${b.id}/cash-collected`), 409);
  for (const s of ['Confirmed', 'In Progress', 'Completed']) ok(await status(ali, b.id, s));
  ok(await ali.post(`/bookings/${b.id}/cash-collected`), 201);
  refused(await ali.post(`/bookings/${b.id}/cash-collected`), 409);
});

test('reviews update ratings; hidden reviews do not count', async () => {
  const body = { bookingId: booking.id, stars: 4, work: 5, punct: 3, comm: 4, value: 4, text: 'Good work' };
  const review = ok(await sara.post('/reviews', body), 201);
  refused(await sara.post('/reviews', body), 409);
  refused(await omar.post('/reviews', body), 404);
  const [second] = (await M.Booking.find({ provider: aliId, status: 'Completed', _id: { $ne: booking.id } }));
  ok(await sara.post('/reviews', { ...body, bookingId: second.id, stars: 1, text: '=HYPERLINK("x")' }), 201);

  let d = ok(await guest.get(`/providers/${aliId}`));
  assert.deepEqual([d.provider.rating, d.provider.reviewCount], [2.5, 2]);
  assert.equal(d.distribution[4] + d.distribution[1], 2);
  assert.equal(ok(await guest.get('/providers?sort=rating')).items[0].name, 'Ali Electric', 'unrated sorts last');

  ok(await ali.post(`/reviews/${review.id}/report`), 204);
  assert.equal(ok(await admin.get('/admin/reviews?reported=true')).total, 1);
  ok(await admin.patch(`/admin/reviews/${review.id}/visibility`, { hidden: true }));
  d = ok(await guest.get(`/providers/${aliId}`));
  assert.deepEqual([d.provider.rating, d.provider.reviewCount, d.distribution[4]], [1, 1, 0]);
  assert.equal(ok(await guest.get(`/providers/${aliId}/reviews`)).total, 1);
  ok(await admin.patch(`/admin/reviews/${review.id}/visibility`, { hidden: false }));
  assert.equal(ok(await guest.get(`/providers/${aliId}`)).provider.rating, 2.5);
});

test('saved providers, notifications, complaints and contact form', async () => {
  ok(await sara.put(`/saved/${aliId}`), 204);
  ok(await sara.put(`/saved/${aliId}`), 204);
  assert.equal(ok(await sara.get('/saved')).items.length, 1);
  assert.equal(ok(await omar.get('/saved')).items.length, 0);
  ok(await sara.delete(`/saved/${aliId}`), 204);

  const n = ok(await sara.get('/notifications'));
  assert.ok(n.unread > 0);
  refused(await omar.delete(`/notifications/${n.items[0].id}`), 404);
  ok(await sara.patch(`/notifications/${n.items[0].id}/read`), 204);
  ok(await sara.patch('/notifications/read-all'), 204);
  assert.equal(ok(await sara.get('/notifications')).unread, 0);

  const c = ok(await sara.post('/complaints', { bookingId: booking.id, type: 'Service quality', description: 'The fan is still noisy.' }), 201);
  ok(await admin.patch(`/admin/complaints/${c.id}`, { status: 'Resolved', priority: 'High', adminNote: 'Visit arranged' }));
  assert.equal(ok(await sara.get('/complaints')).items[0].status, 'Resolved');
  assert.equal(ok(await omar.get('/complaints')).total, 0);

  ok(await guest.post('/contact', { name: 'Visitor', email: 'v@test.pk', message: 'Do you serve Multan?' }), 201);
  assert.equal(ok(await admin.get('/admin/contact-messages')).total, 1);
  ok(await guest.post('/newsletter', { email: 'v@test.pk' }), 201);
  refused(await guest.post('/newsletter', { email: 'v@test.pk' }), 409);
});

test('admin overview, search, reports and CSV export', async () => {
  const o = ok(await admin.get('/admin/overview'));
  assert.ok(o.bookings >= 5 && o.bookingsByCategory.Electrical === o.bookings);
  assert.equal(ok(await admin.get('/admin/users?q=omar')).total >= 1, true);
  assert.equal(ok(await admin.get('/admin/providers?q=bilal&status=Approved')).total, 1);
  assert.equal(ok(await admin.get(`/bookings?q=${booking.number}`)).total, 1);
  const report = ok(await admin.get('/admin/reports/bookings?status=Completed&limit=1'));
  assert.equal(report.total, 2);
  assert.equal(report.completed, 2);
  const csv = await admin.get('/admin/reports/bookings.csv?status=Completed');
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  assert.equal(csv.body.trim().split('\r\n').length, 3);
  refused(await sara.get('/admin/reports/bookings.csv'), 403);
  const toCsv = require('../utils/csv');
  assert.equal(toCsv([['=1+1', 'a"b']]), `"'=1+1","a""b"`);
});

test('suspension hides a provider; deactivated category hides its providers', async () => {
  const user = ok(await admin.get('/admin/users?q=bilal@test.pk')).items[0];
  ok(await admin.patch(`/admin/users/${user.id}/status`, { suspended: true }));
  assert.equal(ok(await guest.get('/providers')).total, 1);
  refused(await bilal.get('/provider/profile'), 403, 'SUSPENDED');
  ok(await admin.patch(`/admin/users/${user.id}/status`, { suspended: false }));
  refused(await bilal.get('/provider/profile'), 401);
  ok(await admin.patch(`/admin/categories/${cat.id}`, { active: false }));
  assert.equal(ok(await guest.get('/providers')).total, 0);
  refused(await book(sara, '11:00', day(9)), 409, 'NOT_BOOKABLE');
  refused(await admin.delete(`/admin/categories/${cat.id}`), 409, 'IN_USE');
  refused(await guest.get('/providers/not-an-id'), 400);
  refused(await guest.get('/does-not-exist'), 404);
});
