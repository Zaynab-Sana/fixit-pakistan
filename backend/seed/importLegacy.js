// Imports data saved by the old LocalStorage version of the site (see export-from-browser.js).
//   npm run import:legacy -- "C:\Users\you\Downloads\fixit2-export.json"
// Run it before you start editing in the new version: running it again creates no duplicates, but it
// applies your old profile, service and availability settings again. Notifications are not imported. Imported accounts have no usable password:
// use "Forgot password" for each one you want to sign in to.
const fs = require('fs');
const crypto = require('crypto');
const env = require('../config/env');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const M = require('../models');
const C = require('../utils/constants');
const { isDate } = require('../utils/time');
const { escapeRegex } = require('../utils/text');
const auth = require('../services/authService');
const ratings = require('../services/ratingService');
const { seedDemo } = require('./demo');
const pristine = require('./data/legacy-demo.json').fixit2;

const list = (v) => (Array.isArray(v) ? v : []);
const text = (v, max, fallback = '') => String(v ?? '').trim().slice(0, max) || fallback;
const oneOf = (values, v, fallback) => (values.includes(v) ? v : fallback);
const price = (v) => Math.max(C.MIN_PRICE, Math.round(Number(v)) || C.MIN_PRICE);
const exact = (s) => new RegExp(`^${escapeRegex(s)}$`, 'i');

async function importLegacy(file) {
  const data = file?.fixit2;
  if (!data || !Array.isArray(data.users)) throw new Error('This is not a FixIt export file.');
  await seedDemo(); // the demo records the old data refers to must exist first
  const report = { added: {}, skipped: [] };
  const added = (kind) => { report.added[kind] = (report.added[kind] || 0) + 1; };
  const attempt = async (label, fn) => {
    try { await fn(); } catch (e) { report.skipped.push(`${label}: ${e.code === 11000 ? 'clashes with an existing record' : e.message}`); }
  };
  // Creates a record once; on later runs returns the one already imported.
  const once = async (Model, legacyId, kind, make) => {
    const existing = await Model.findOne({ legacyId });
    if (existing) return existing;
    const doc = await Model.create({ ...(await make()), legacyId, isDemo: true });
    added(kind);
    return doc;
  };

  const users = new Map();
  for (const u of data.users) {
    await attempt(`account ${u.email}`, async () => {
      const email = text(u.email, 254).toLowerCase();
      let user = await M.User.findOne({ email });
      if (!user) {
        // A file can be edited by anyone, so it may never create an administrator.
        if (!['customer', 'provider'].includes(u.role)) throw new Error('administrator accounts are not imported');
        user = await M.User.create({
          name: text(u.name, 80), email, role: u.role, phone: text(u.phone, 20), city: oneOf(C.CITIES, u.city, undefined),
          suspended: u.suspended === true, passwordHash: await auth.hashPassword(crypto.randomBytes(32).toString('hex')), isDemo: true,
        });
        added('accounts');
      }
      users.set(String(u.id), user);
    });
  }

  const category = async (name) => {
    const clean = text(String(name).replace(/[<>"'`]/g, ''), 50);
    let found = await M.ServiceCategory.findOne({ name: exact(clean) });
    if (!found) { found = await M.ServiceCategory.create({ name: clean, isDemo: true }); added('categories'); }
    return found;
  };
  for (const name of list(data.catx)) await attempt(`category ${name}`, () => category(name));
  for (const name of list(data.catoff)) await M.ServiceCategory.updateOne({ name: exact(String(name)) }, { active: false });

  const providers = new Map();
  for (const p of list(data.providers)) {
    await attempt(`provider ${p.name}`, async () => {
      // Seeded providers have ids 1-31; ones registered in the old site have large timestamp ids.
      const original = pristine.providers.find((x) => x.id === p.id);
      let profile = original && (await M.ProviderProfile.findOne({ legacyId: `provider-${p.id}` }));
      if (profile) {
        // Apply only what you changed in the old site.
        const changed = (key) => p[key] !== undefined && p[key] !== original[key];
        if (changed('name')) profile.displayName = text(p.name, 80);
        if (changed('price')) profile.basePrice = price(p.price);
        if (changed('desc')) profile.bio = text(p.desc, 1000);
        if (changed('city')) Object.assign(profile, { city: oneOf(C.CITIES, p.city, profile.city), neighbourhood: '' });
        if (changed('ok')) profile.status = oneOf(C.PROVIDER_STATUS, p.ok, profile.status);
      } else {
        const user = users.get(String(p.uid));
        profile = (user && (await M.ProviderProfile.findOne({ user: user._id }))) || (await M.ProviderProfile.findOne({ legacyId: `old-provider-${p.id}` }));
        if (!profile) {
          const cat = await category(p.cat);
          profile = new M.ProviderProfile({
            legacyId: `old-provider-${p.id}`, isDemo: true, user: user?._id, displayName: text(p.name, 80), category: cat._id,
            city: oneOf(C.CITIES, p.city, 'Lahore'), basePrice: price(p.price), experienceYears: Math.min(50, Math.max(0, Number(p.exp) || 0)),
            bio: text(p.desc, 1000), status: oneOf(C.PROVIDER_STATUS, p.ok, 'Pending'),
          });
          added('providers');
        }
      }
      const cat = await M.ServiceCategory.findById(profile.category);
      profile.searchText = auth.searchText(profile, cat?.name);
      await profile.save();
      await M.Availability.updateOne({ provider: profile._id }, { $setOnInsert: { isDemo: true } }, { upsert: true, setDefaultsOnInsert: true });
      providers.set(String(p.id), profile);
    });
  }

  for (const s of list(data.svcs)) {
    const provider = providers.get(String(s.pid));
    if (!provider) continue;
    await attempt(`service ${s.name}`, async () => {
      const values = { price: price(s.price), minutes: Math.min(600, Math.max(15, Number(s.mins) || 60)), active: s.on !== false };
      const existing = await M.Service.findOne({ provider: provider._id, name: text(s.name, 80), deleted: false });
      if (existing) { existing.set(values); await existing.save(); } else {
        await M.Service.create({ ...values, provider: provider._id, name: text(s.name, 80), isDemo: true });
        added('services');
      }
    });
  }

  for (const [pid, a] of Object.entries(data.avail || {})) {
    const provider = providers.get(pid);
    if (!provider) continue;
    await attempt(`availability of ${provider.displayName}`, async () => {
      const doc = await M.Availability.findOne({ provider: provider._id });
      doc.set({
        days: list(a.days), start: oneOf(C.SLOTS, a.start, '09:00'), end: oneOf(C.SLOTS, a.end, '17:00'),
        maxPerDay: Math.min(5, Math.max(1, Number(a.max) || 4)), offDates: list(a.off).filter((d) => isDate(String(d))),
      });
      await doc.save();
    });
  }

  const bookings = new Map();
  for (const b of list(data.bookings)) {
    await attempt(`booking ${b.id}`, async () => {
      // The one booking the old site started with is already part of the demo data.
      if (b.id === 'FIX-2026-1046') return bookings.set(b.id, await M.Booking.findOne({ legacyId: b.id }));
      const customer = users.get(String(b.cid));
      const provider = providers.get(String(b.pid));
      if (!customer || !provider) throw new Error('its customer or provider was not imported');
      if (!isDate(String(b.date))) throw new Error('invalid date');
      const doc = await once(M.Booking, `old-${b.id}-${b.cid}-${b.date}-${b.slot}`, 'bookings', async () => {
        const free = !(await M.Booking.exists({ number: b.id }));
        const cat = await M.ServiceCategory.findById(provider.category);
        const service = await M.Service.findOne({ provider: provider._id, name: b.svc });
        const status = oneOf(C.BOOKING_STATUS, b.status, 'Pending');
        return {
          number: free && /^FIX-\d{4}-\d+$/.test(b.id) ? b.id : `FIX-2026-${await M.Counter.next('booking', 1047)}`,
          customer: customer._id, customerName: customer.name, provider: provider._id, providerName: provider.displayName,
          service: service?._id, serviceName: text(b.svc || b.cat, 80, 'Service'), categoryName: text(b.cat || cat?.name, 50),
          price: Math.max(0, Math.round(Number(b.price)) || 0), date: b.date, slot: b.slot,
          address: text(b.addr, 200, 'Not recorded'), problem: text(b.note, 1000, 'Not recorded'),
          method: oneOf(C.PAYMENT_METHODS, b.method, 'Cash'), status, holdsSlot: status !== 'Cancelled',
          paymentStatus: oneOf(C.BOOKING_PAYMENT_STATUS, b.pay, 'Unpaid'), history: [{ status, by: customer._id }],
        };
      });
      bookings.set(b.id, doc);
    });
  }
  // New bookings must be numbered after the imported ones.
  const highest = Math.max(0, ...(await M.Booking.find({}, 'number')).map((b) => Number(b.number.split('-')[2]) || 0));
  await M.Counter.updateOne({ _id: 'booking' }, { $max: { seq: highest - 1046 } }, { upsert: true });

  for (const t of list(data.tx)) {
    const booking = bookings.get(t.bid);
    if (!booking || t.bid === 'FIX-2026-1046') continue;
    await attempt(`payment ${t.id}`, async () => {
      const payment = await once(M.Payment, `old-${t.id}-${booking.legacyId}`, 'payments', async () => ({
        number: `TX-${await M.Counter.next('payment')}`, booking: booking._id, amount: Math.round(Number(t.amt)) || 0,
        method: booking.method, status: 'Success', gatewayRef: 'IMPORTED', paidAt: new Date(),
      }));
      if (C.REFUND_STATUS.includes(t.refund)) {
        await once(M.Refund, `refund-${payment.legacyId}`, 'refunds', async () => ({
          payment: payment._id, booking: booking._id, customer: booking.customer, status: t.refund,
        }));
      }
    });
  }

  for (const r of list(data.reviews)) {
    await attempt(`review ${r.id}`, async () => {
      if (r.demo) {
        // Already seeded; carry over moderation you did on it.
        const flags = { ...(r.hidden === true && { hidden: true }), ...(r.reported === true && { reported: true }) };
        if (Object.keys(flags).length) await M.Review.updateOne({ legacyId: String(r.bid) }, flags);
        return;
      }
      const booking = bookings.get(r.bid);
      if (!booking) throw new Error('its booking was not imported');
      if (await M.Review.exists({ booking: booking._id })) return;
      await once(M.Review, `old-review-${r.id}`, 'reviews', async () => ({
        booking: booking._id, customer: booking.customer, customerName: booking.customerName, provider: booking.provider,
        stars: Number(r.stars), text: text(r.text, 1000), hidden: r.hidden === true, reported: r.reported === true,
      }));
    });
  }

  for (const c of list(data.complaints)) {
    await attempt(`complaint ${c.id}`, async () => {
      const customer = users.get(String(c.uid));
      if (!customer) throw new Error('its customer was not imported');
      await once(M.Complaint, `old-${c.id}-${c.uid}`, 'complaints', async () => ({
        number: `CMP-${await M.Counter.next('complaint')}`, customer: customer._id, booking: bookings.get(c.bid)?._id,
        type: oneOf(C.COMPLAINT_TYPES, c.type, 'Other'), description: text(c.text, 2000),
        status: oneOf(C.COMPLAINT_STATUS, c.status, 'Open'), priority: oneOf(C.PRIORITIES, c.priority, 'Normal'), adminNote: text(c.note, 1000),
      }));
    });
  }

  for (const p of list(data.payouts)) {
    await attempt(`payout ${p.id}`, async () => {
      const provider = providers.get(String(p.pid));
      if (!provider) throw new Error('its provider was not imported');
      await once(M.PayoutRequest, `old-${p.id}-${p.pid}`, 'payouts', async () => ({
        number: `PO-${await M.Counter.next('payout')}`, provider: provider._id, amount: Math.round(Number(p.amt)),
        status: oneOf(C.PAYOUT_STATUS, p.status, 'Requested'),
      }));
    });
  }

  const demoCustomer = await M.User.findOne({ email: 'customer@fixit.demo' });
  for (const id of list(file.fav)) {
    const provider = providers.get(String(id));
    if (provider) await M.SavedProvider.updateOne({ customer: demoCustomer._id, provider: provider._id }, {}, { upsert: true });
  }
  for (const m of list(file.contact)) {
    await attempt(`contact message ${m.ref}`, () =>
      once(M.ContactMessage, `old-${m.ref}-${text(m.e, 254)}`, 'contactMessages', async () => ({
        reference: `SUP-${await M.Counter.next('contact')}`, name: text(m.n, 80), email: text(m.e, 254), message: text(m.m, 2000),
      })));
  }
  for (const email of list(file.news)) {
    await attempt(`subscriber ${email}`, () => M.Subscriber.updateOne({ email: text(email, 254).toLowerCase() }, {}, { upsert: true }));
  }

  for (const p of await M.ProviderProfile.find({}, '_id')) await ratings.recompute(p._id);
  return report;
}

async function main() {
  const path = process.argv[2];
  if (!path) throw new Error('Give the path of the export file: npm run import:legacy -- "path\\to\\fixit2-export.json"');
  if (env.isProd) throw new Error('Importing demo data is disabled in production.');
  const file = JSON.parse(fs.readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
  await connectDB(env.MONGODB_URI);
  const { added, skipped } = await importLegacy(file);
  console.log('Imported:', Object.keys(added).length ? added : 'nothing new');
  if (skipped.length) console.log(`Skipped ${skipped.length}:\n  ${skipped.join('\n  ')}`);
}

if (require.main === module) {
  main().catch((e) => { console.error(`Import failed: ${e.message}`); process.exitCode = 1; }).finally(() => mongoose.disconnect());
}
module.exports = { importLegacy };
