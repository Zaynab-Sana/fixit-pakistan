const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { setup, start } = require('./helpers');

setup('seed');
const M = require('../models');
const { seedBase } = require('../seed/base');
const { seedDemo } = require('../seed/demo');
const { importLegacy } = require('../seed/importLegacy');
const used = require('./fixtures/legacy-used.json');

let env;
before(async () => { env = await start(); });
after(async () => env.stop());

const counts = async () => Object.fromEntries(await Promise.all(Object.entries(M).map(async ([k, m]) => [k, await m.countDocuments()])));
const signIn = async (email, password) => {
  const c = env.client();
  assert.equal((await c.post('/auth/login', { email, password })).status, 200, email);
  return c;
};

test('seeding after the starter seed loads the original dataset', async () => {
  await seedBase();
  await seedDemo();
  const n = await counts();
  assert.deepEqual([n.ProviderProfile, n.Review, n.ServiceCategory, n.User, n.Booking], [31, 268, 12, 3, 8]);
  assert.equal(await M.ProviderProfile.countDocuments({ status: 'Pending' }), 3);
  const ali = await M.ProviderProfile.findOne({ displayName: 'Muhammad Ali' });
  assert.deepEqual([ali.ratingCount, ali.ratingAvg.toFixed(2), ali.neighbourhood, ali.experienceYears], [11, '4.82', 'Gulberg', 2]);
  for (const [name, Model] of Object.entries(M)) {
    if (name !== 'Counter') assert.equal(await Model.countDocuments({ isDemo: { $ne: true } }), 0, `${name} not marked as demo`);
  }
  for (const u of await M.User.find().select('+passwordHash')) assert.match(u.passwordHash, /^\$2[aby]\$/);
});

test('running the seed again changes nothing', async () => {
  const before = await counts();
  await seedDemo();
  assert.deepEqual(await counts(), before);
});

test('each demo dashboard has something to act on', async () => {
  const admin = await signIn('admin@fixit.demo', 'Admin@123');
  const customer = await signIn('customer@fixit.demo', 'Customer@123');
  const provider = await signIn('provider@fixit.demo', 'Provider@123');
  const o = (await admin.get('/admin/overview')).body;
  assert.deepEqual([o.openRefunds, o.openComplaints, o.pendingApprovals, o.activeProviders], [1, 1, 3, 28]);
  const e = (await provider.get('/provider/earnings')).body;
  assert.equal(e.available, 1500);
  const mine = (await customer.get('/bookings')).body.items;
  for (const s of ['Pending', 'Confirmed', 'Completed', 'Cancelled']) assert.ok(mine.some((b) => b.status === s), s);
  assert.ok(mine.some((b) => b.paymentStatus === 'Failed'));
});

test('importing data from the old site, twice', async () => {
  const report = await importLegacy(structuredClone(used));
  assert.deepEqual(report.added, {
    accounts: 2, categories: 1, providers: 1, bookings: 2, payments: 1, refunds: 1, reviews: 1, complaints: 1, contactMessages: 1,
  }, JSON.stringify(report));
  assert.equal(report.skipped.length, 1);
  assert.match(report.skipped[0], /administrator/);
  assert.equal(await M.User.countDocuments({ email: 'sneaky@example.com' }), 0);
  assert.equal((await M.ProviderProfile.findOne({ displayName: 'Old Provider' })).status, 'Pending');
  assert.equal(await M.Review.countDocuments({ hidden: true }), 1);
  assert.equal(new Set((await M.Booking.find()).map((b) => b.number)).size, 10);

  const first = await counts();
  const again = await importLegacy(structuredClone(used));
  assert.deepEqual(again.added, {});
  assert.deepEqual(await counts(), first);

  const login = await env.client().post('/auth/login', { email: 'old@example.com', password: 'h123' });
  assert.equal(login.status, 401, 'old hashes must not work');
  await assert.rejects(importLegacy({ nothing: true }), /not a FixIt export/);
});

test('a new booking after importing gets an unused number', async () => {
  const customer = await signIn('customer@fixit.demo', 'Customer@123');
  const usman = await M.ProviderProfile.findOne({ displayName: 'Usman Electric Works' });
  const service = await M.Service.findOne({ provider: usman._id });
  const time = require('../utils/time');
  let date = time.addDays(time.today(), 40);
  if (time.weekday(date) === 0) date = time.addDays(date, 1);
  const r = await customer.post('/bookings', { providerId: usman.id, serviceId: service.id, date, slot: '17:00', address: 'House 2, Lahore', problem: 'Fan repair', method: 'Cash' });
  assert.equal(r.status, 201, JSON.stringify(r.body));
});
