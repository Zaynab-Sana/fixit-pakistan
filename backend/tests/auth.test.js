const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');

// Always a throw-away database: it is dropped before and after the tests.
Object.assign(process.env, {
  NODE_ENV: 'test',
  MONGODB_URI: process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/fixit_test?replicaSet=rs0',
  JWT_SECRET: 'test-secret-test-secret-test-secret-123',
  APP_URL: 'http://localhost:5000',
});
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const { connectDB } = require('../config/db');
const M = require('../models');
const app = require('../app');
const { outbox } = require('../services/mailService');
const { requireApprovedProvider, requireRole } = require('../middleware/auth');

let server, url;
async function api(method, path, { body, cookie, origin, raw } = {}) {
  const res = await fetch(url + path, {
    method,
    headers: {
      ...(body || raw ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...(origin ? { Origin: origin } : {}),
    },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  const setCookie = res.headers.get('set-cookie');
  return {
    status: res.status,
    headers: res.headers,
    body: text && text.startsWith('{') ? JSON.parse(text) : text,
    text,
    setCookie,
    cookie: setCookie?.split(';')[0],
  };
}

before(async () => {
  if (!new URL(process.env.MONGODB_URI).pathname.includes('test')) throw new Error('Test database name must contain "test".');
  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.dropDatabase();
  await connectDB(process.env.MONGODB_URI);
  await M.ServiceCategory.create({ name: 'Electrical', builtIn: true });
  server = app.listen(0);
  url = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

const sara = { name: 'Sara Test', email: 'sara@example.com', password: 'Passw0rd!', city: 'Lahore', acceptTerms: true };
const login = (email, password) => api('POST', '/api/v1/auth/login', { body: { email, password } });

test('health reports the database connection', async () => {
  const r = await api('GET', '/api/v1/health');
  assert.equal(r.status, 200);
  assert.equal(r.body.database, 'connected');
});

test('customer registration hashes the password and sets a protected cookie', async () => {
  const r = await api('POST', '/api/v1/auth/register', { body: sara });
  assert.equal(r.status, 201, r.text);
  assert.equal(r.body.user.role, 'customer');
  assert.doesNotMatch(r.text, /password|passwordHash|tokenVersion|\$2[aby]\$/i);
  assert.match(r.setCookie, /HttpOnly/);
  assert.match(r.setCookie, /SameSite=Strict/);
  const stored = await M.User.findOne({ email: sara.email }).select('+passwordHash');
  assert.match(stored.passwordHash, /^\$2[aby]\$/);
});

test('registration rejects duplicates, self-assigned roles and bad input', async () => {
  const dup = await api('POST', '/api/v1/auth/register', { body: { ...sara, email: 'SARA@example.com' } });
  assert.equal(dup.status, 409);
  const admin = await api('POST', '/api/v1/auth/register', { body: { ...sara, email: 'x@example.com', role: 'admin' } });
  assert.equal(admin.status, 400);
  assert.equal(await M.User.countDocuments({ email: 'x@example.com' }), 0);
  const short = await api('POST', '/api/v1/auth/register', { body: { ...sara, email: 'y@example.com', password: '123' } });
  assert.equal(short.body.error.fields.password, 'Password needs at least 8 characters.');
  const terms = await api('POST', '/api/v1/auth/register', { body: { ...sara, email: 'z@example.com', acceptTerms: false } });
  assert.equal(terms.status, 400);
});

test('operator injection and malformed JSON are rejected', async () => {
  const inj = await api('POST', '/api/v1/auth/login', { body: { email: { $ne: null }, password: 'x' } });
  assert.equal(inj.status, 400);
  assert.equal(inj.body.error.code, 'BAD_INPUT');
  const bad = await api('POST', '/api/v1/auth/login', { raw: '{oops' });
  assert.equal(bad.body.error.code, 'BAD_JSON');
});

test('login gives the same answer for a wrong password and an unknown email', async () => {
  const a = await login(sara.email, 'wrong-password');
  const b = await login('nobody@example.com', 'wrong-password');
  assert.equal(a.status, 401);
  assert.deepEqual(a.body, b.body);
  assert.equal((await login(sara.email, sara.password)).status, 200);
});

test('current user needs a valid, unexpired, untampered token', async () => {
  assert.equal((await api('GET', '/api/v1/auth/me')).status, 401);
  const { cookie } = await login(sara.email, sara.password);
  assert.equal((await api('GET', '/api/v1/auth/me', { cookie })).body.user.email, sara.email);
  assert.equal((await api('GET', '/api/v1/auth/me', { cookie: cookie.slice(0, -3) + 'abc' })).status, 401);
  const user = await M.User.findOne({ email: sara.email });
  const expired = jwt.sign({ sub: user.id, v: user.tokenVersion, exp: 1000 }, process.env.JWT_SECRET);
  const r = await api('GET', '/api/v1/auth/me', { cookie: `fixit_token=${expired}` });
  assert.equal(r.body.error.code, 'SESSION_EXPIRED');
});

test('profile update cannot change role or email', async () => {
  const { cookie } = await login(sara.email, sara.password);
  const ok = await api('PATCH', '/api/v1/auth/me', { cookie, body: { name: 'Sara Khan', city: 'Karachi' } });
  assert.equal(ok.body.user.name, 'Sara Khan');
  assert.equal((await api('PATCH', '/api/v1/auth/me', { cookie, body: { role: 'admin' } })).status, 400);
});

test('writes from another website are blocked', async () => {
  const r = await api('POST', '/api/v1/auth/login', { origin: 'https://evil.example', body: { email: sara.email, password: sara.password } });
  assert.equal(r.status, 403);
  assert.equal(r.headers.get('access-control-allow-origin'), null);
});

test('suspension ends an existing session and blocks login', async () => {
  const { cookie } = await login(sara.email, sara.password);
  await M.User.updateOne({ email: sara.email }, { suspended: true });
  assert.equal((await api('GET', '/api/v1/auth/me', { cookie })).status, 403);
  assert.equal((await login(sara.email, sara.password)).status, 403);
  await M.User.updateOne({ email: sara.email }, { suspended: false });
});

test('logout invalidates the old token even if it was copied', async () => {
  const { cookie } = await login(sara.email, sara.password);
  assert.equal((await api('POST', '/api/v1/auth/logout', { cookie })).status, 204);
  assert.equal((await api('GET', '/api/v1/auth/me', { cookie })).status, 401);
});

test('change password needs the current one and ends other sessions', async () => {
  const one = await login(sara.email, sara.password);
  const two = await login(sara.email, sara.password);
  const wrong = await api('PATCH', '/api/v1/auth/password', { cookie: one.cookie, body: { currentPassword: 'nope', newPassword: 'NewPassw0rd!' } });
  assert.equal(wrong.status, 400);
  const ok = await api('PATCH', '/api/v1/auth/password', { cookie: one.cookie, body: { currentPassword: sara.password, newPassword: 'NewPassw0rd!' } });
  assert.equal(ok.status, 200, ok.text);
  assert.equal((await api('GET', '/api/v1/auth/me', { cookie: two.cookie })).status, 401);
  assert.equal((await api('GET', '/api/v1/auth/me', { cookie: ok.cookie })).status, 200);
  assert.equal((await login(sara.email, sara.password)).status, 401);
});

test('password reset link works once, expires, and does not reveal accounts', async () => {
  const unknown = await api('POST', '/api/v1/auth/forgot-password', { body: { email: 'nobody@example.com' } });
  assert.equal(outbox.length, 0);
  const known = await api('POST', '/api/v1/auth/forgot-password', { body: { email: sara.email } });
  assert.deepEqual(known.body, unknown.body);
  const token = outbox.pop().link.split('#reset/')[1];
  const body = { token, password: 'Reset123!' };
  assert.equal((await api('POST', '/api/v1/auth/reset-password', { body })).status, 200);
  assert.equal((await api('POST', '/api/v1/auth/reset-password', { body })).status, 400);
  assert.equal((await login(sara.email, 'Reset123!')).status, 200);

  await api('POST', '/api/v1/auth/forgot-password', { body: { email: sara.email } });
  const late = outbox.pop().link.split('#reset/')[1];
  await M.User.updateOne({ email: sara.email }, { resetExpires: new Date(Date.now() - 1000) });
  assert.equal((await api('POST', '/api/v1/auth/reset-password', { body: { token: late, password: 'Other123!' } })).status, 400);
});

const ali = {
  name: 'Ali Electric', email: 'ali@example.com', password: 'Passw0rd!', city: 'Lahore', neighbourhood: 'DHA',
  category: 'electrical', experienceYears: 5, basePrice: 1000, bio: 'Wiring and fittings for homes.', acceptTerms: true,
};

test('provider application is Pending with profile, availability, services and admin notice', async () => {
  const admin = await M.User.create({ name: 'Admin', email: 'admin@example.com', role: 'admin', passwordHash: 'x' });
  const r = await api('POST', '/api/v1/auth/register-provider', { body: ali });
  assert.equal(r.status, 201, r.text);
  assert.equal(r.body.provider.status, 'Pending');
  assert.equal(await M.Availability.countDocuments({ provider: r.body.provider.id }), 1);
  assert.equal(await M.Service.countDocuments({ provider: r.body.provider.id }), 2);
  assert.equal(await M.Notification.countDocuments({ user: admin._id }), 1);
  const bad = await api('POST', '/api/v1/auth/register-provider', { body: { ...ali, email: 'b@example.com', category: 'Nope' } });
  assert.equal(bad.status, 400);
  assert.equal(await M.User.countDocuments({ email: 'b@example.com' }), 0);
});

test('role and approval guards', async () => {
  const user = await M.User.findOne({ email: ali.email });
  await assert.rejects(requireApprovedProvider({ user }, {}, () => {}), { code: 'PROVIDER_NOT_APPROVED' });
  await M.ProviderProfile.updateOne({ user: user._id }, { status: 'Approved' });
  const req = { user };
  await requireApprovedProvider(req, {}, () => {});
  assert.equal(req.provider.status, 'Approved');
  assert.throws(() => requireRole('admin')({ user }, {}, () => {}), { code: 'FORBIDDEN' });
});

test('database indexes block double booking but free cancelled slots', async () => {
  const id = () => new mongoose.Types.ObjectId();
  const provider = id();
  const booking = (number, extra = {}) => ({
    number, customer: id(), provider, serviceName: 's', categoryName: 'c', providerName: 'p', customerName: 'n',
    price: 500, date: '2027-01-04', slot: '09:00', address: 'a', problem: 'p', method: 'Cash', ...extra,
  });
  const results = await Promise.allSettled([M.Booking.create(booking('A')), M.Booking.create(booking('B'))]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  await M.Booking.updateMany({ provider }, { holdsSlot: false, status: 'Cancelled' });
  await M.Booking.create(booking('C'));
});

test('counter gives unique numbers under concurrency', async () => {
  const n = await Promise.all(Array.from({ length: 20 }, () => M.Counter.next('t', 1047)));
  assert.equal(new Set(n).size, 20);
  assert.equal(Math.min(...n), 1047);
});

test('security headers keep the existing inline handlers working', async () => {
  const r = await api('GET', '/');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-security-policy'), /script-src-attr 'unsafe-inline'/);
  assert.equal(r.headers.get('x-powered-by'), null);
  assert.equal((await api('GET', '/api/v1/nope')).status, 404);
  assert.equal((await api('GET', '/.env')).status, 404);
});

test('repeated wrong logins are rate limited', async () => {
  process.env.TEST_RATE_LIMIT = '1';
  let last;
  for (let i = 0; i < 11; i++) last = await login('nobody@example.com', 'wrong-password');
  delete process.env.TEST_RATE_LIMIT;
  assert.equal(last.status, 429);
});
