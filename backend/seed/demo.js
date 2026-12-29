// Full demo dataset. Safe to run again: records that already exist are left as they are.
//   npm run seed                      add whatever is missing
//   npm run seed -- --reset --yes     ERASE the database and load the demo data afresh
// data/legacy-demo.json was captured from the original LocalStorage version of the site.
const env = require('../config/env');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const M = require('../models');
const C = require('../utils/constants');
const time = require('../utils/time');
const auth = require('../services/authService');
const ratings = require('../services/ratingService');
const { seedBase } = require('./base');
const legacy = require('./data/legacy-demo.json').fixit2;

const inspectionPrice = (price) => Math.max(200, Math.round((price * 0.6) / 50) * 50);

async function seedProviders() {
  const categories = new Map((await M.ServiceCategory.find()).map((c) => [c.name, c]));
  const demoUser = await M.User.findOne({ email: 'provider@fixit.demo' });
  const ids = new Map();
  for (const p of legacy.providers) {
    const legacyId = `provider-${p.id}`;
    let profile = await M.ProviderProfile.findOne({ legacyId });
    if (!profile) {
      const category = categories.get(p.cat);
      if (!category) throw new Error(`Category "${p.cat}" is missing. Was it renamed? Use --reset --yes to start again.`);
      profile = (p.id === 1 && (await M.ProviderProfile.findOne({ user: demoUser._id }))) || new M.ProviderProfile({ user: p.id === 1 ? demoUser._id : undefined });
      profile.set({
        legacyId, isDemo: true, displayName: p.name, category: category._id, city: p.city, neighbourhood: p.hood,
        basePrice: p.price, experienceYears: p.exp, skills: p.skills, availableNow: p.avail, status: p.ok,
      });
      profile.searchText = auth.searchText(profile, category.name);
      await profile.save();
    }
    ids.set(p.id, profile._id);
    await M.Availability.updateOne({ provider: profile._id }, { $setOnInsert: { isDemo: true } }, { upsert: true, setDefaultsOnInsert: true });
    if (!(await M.Service.exists({ provider: profile._id }))) {
      await M.Service.create([
        { provider: profile._id, name: `${p.cat} repair`, price: p.price, minutes: 60, isDemo: true },
        { provider: profile._id, name: `${p.cat} inspection`, price: inspectionPrice(p.price), minutes: 30, isDemo: true },
      ]);
    }
  }
  return ids;
}

async function seedReviews(ids) {
  const have = new Set((await M.Review.find({ legacyId: /^DEMO-/ }, 'legacyId')).map((r) => r.legacyId));
  const docs = legacy.reviews.filter((r) => !have.has(r.bid)).map((r) => {
    const at = new Date(`${r.date}T12:00:00+05:00`);
    return {
      legacyId: r.bid, isDemo: true, provider: ids.get(r.pid), customerName: r.cust, stars: r.stars,
      work: r.work, punct: r.punct, comm: r.comm, value: r.value, text: r.text, createdAt: at, updatedAt: at,
    };
  });
  if (docs.length) await M.Review.insertMany(docs, { timestamps: false });
}

// Nearest working day (Monday to Saturday) with a free slot, searching forwards or backwards from today.
async function freeSlot(provider, offset, session) {
  const direction = offset < 0 ? -1 : 1;
  for (let n = offset; Math.abs(n) < 200; n += direction) {
    const date = time.addDays(time.today(), n);
    if (time.weekday(date) === 0) continue;
    const taken = await M.Booking.find({ provider, date, holdsSlot: true }, 'slot').session(session);
    if (taken.length >= 4) continue;
    const slot = C.SLOTS.find((s) => !taken.some((b) => b.slot === s));
    if (slot) return { date, slot };
  }
  throw new Error('No free slot found for demo bookings.');
}

// Bookings in every state, so each dashboard button has something to act on. Created once, all or nothing.
async function seedScenario(ids) {
  if (await M.Booking.exists({ legacyId: 'FIX-2026-1046' })) return;
  const customer = await M.User.findOne({ email: 'customer@fixit.demo' });
  const provider = await M.User.findOne({ email: 'provider@fixit.demo' });
  const admin = await M.User.findOne({ email: 'admin@fixit.demo' });

  await mongoose.connection.transaction(async (session) => {
    const one = async (Model, doc) => (await Model.create([{ ...doc, isDemo: true }], { session }))[0];

    async function booking(key, pid, status, paymentStatus, method, offset, problem, fixed) {
      const profile = await M.ProviderProfile.findById(ids.get(pid)).populate('category').session(session);
      const service = await M.Service.findOne({ provider: profile._id, deleted: false }).sort({ createdAt: 1, _id: 1 }).session(session);
      const when = fixed || (await freeSlot(profile._id, offset, session));
      const b = await one(M.Booking, {
        legacyId: key, number: fixed ? key : `FIX-2026-${await M.Counter.next('booking', 1047, session)}`,
        customer: customer._id, customerName: customer.name, provider: profile._id, providerName: profile.displayName,
        service: service._id, serviceName: service.name, categoryName: profile.category.name, price: service.price,
        ...when, address: 'DHA Phase 5, Lahore', problem, method, status, paymentStatus,
        holdsSlot: status !== 'Cancelled', history: [{ status, by: customer._id }],
      });
      if (paymentStatus !== 'Unpaid') {
        const success = paymentStatus !== 'Failed';
        const payment = await one(M.Payment, {
          number: `TX-${await M.Counter.next('payment', 1001, session)}`, booking: b._id, amount: b.price, method,
          status: success ? 'Success' : 'Failed', gatewayRef: 'SIM-DEMO', paidAt: success ? new Date() : undefined,
        });
        b.payment = payment._id;
      }
      return b;
    }

    const first = await booking('FIX-2026-1046', 1, 'Completed', 'Paid', 'Easypaisa Demo', 0, 'AC not cooling', { date: '2026-10-20', slot: '11:00' });
    await booking('demo-completed', 1, 'Completed', 'Paid', 'JazzCash Demo', -9, 'Annual AC service');
    await booking('demo-cash', 1, 'Completed', 'Unpaid', 'Cash', -2, 'Indoor unit leaking water');
    await booking('demo-pending', 1, 'Pending', 'Unpaid', 'Cash', 3, 'AC making a loud noise');
    await booking('demo-confirmed', 1, 'Confirmed', 'Paid', 'Easypaisa Demo', 5, 'Install a new inverter AC');
    const reviewed = await booking('demo-reviewed', 2, 'Completed', 'Paid', 'JazzCash Demo', -6, 'Replace a burnt socket');
    const cancelled = await booking('demo-cancelled', 3, 'Cancelled', 'Paid', 'Easypaisa Demo', 4, 'Kitchen tap leaking');
    await booking('demo-failed', 6, 'Pending', 'Failed', 'JazzCash Demo', 6, 'Washing machine not spinning');

    await one(M.Review, {
      legacyId: 'demo-review', booking: reviewed._id, customer: customer._id, customerName: customer.name, provider: reviewed.provider,
      stars: 4, work: 5, punct: 3, comm: 4, value: 4, text: 'Neat work, arrived a little late.',
    });
    await ratings.recompute(reviewed.provider, session);
    await one(M.Refund, { legacyId: 'demo-refund', payment: cancelled.payment, booking: cancelled._id, customer: customer._id, reason: 'Booking cancelled' });
    await one(M.Complaint, {
      legacyId: 'demo-complaint', number: `CMP-${await M.Counter.next('complaint', 1001, session)}`, customer: customer._id,
      booking: reviewed._id, type: 'Provider did not arrive', description: 'The electrician arrived an hour after the booked slot.',
    });
    await one(M.PayoutRequest, {
      legacyId: 'demo-payout', number: `PO-${await M.Counter.next('payout', 1001, session)}`, provider: first.provider,
      amount: first.price, status: 'Approved', decidedBy: admin._id, decidedAt: new Date(),
    });
    await one(M.ContactMessage, {
      legacyId: 'demo-contact', reference: `SUP-${await M.Counter.next('contact', 1001, session)}`,
      name: 'Demo Visitor', email: 'visitor@example.com', message: 'Do you also cover Sialkot?',
    });
    for (const pid of [2, 3]) await one(M.SavedProvider, { customer: customer._id, provider: ids.get(pid) });
    for (const [user, type, message] of [
      [customer, 'booking', `Booking ${first.number} is now Completed`],
      [provider, 'booking', 'You have a new booking request'],
      [admin, 'refund', `Refund requested for ${cancelled.number}`],
      [admin, 'provider', 'Provider applications are waiting for review'],
    ]) await one(M.Notification, { user: user._id, type, message });
  });
}

async function seedDemo() {
  await seedBase();
  const ids = await seedProviders();
  await seedReviews(ids);
  for (const id of ids.values()) await ratings.recompute(id);
  await seedScenario(ids);
}

async function main() {
  const args = process.argv.slice(2);
  if (env.isProd) throw new Error('Demo accounts have public passwords, so seeding is disabled in production.');
  if (args.includes('--reset') && !args.includes('--yes')) throw new Error('--reset erases every record. Add --yes if you mean it.');
  await connectDB(env.MONGODB_URI);
  if (args.includes('--reset')) {
    await Promise.all(Object.values(M).map((Model) => Model.deleteMany({})));
    console.log('Database erased.');
  }
  await seedDemo();
  const n = async (Model) => Model.countDocuments();
  console.log(`Demo data ready: ${await n(M.ProviderProfile)} providers, ${await n(M.Review)} reviews, ${await n(M.Booking)} bookings, ${await n(M.User)} accounts.`);
  console.log('Sign in: admin@fixit.demo / Admin@123, customer@fixit.demo / Customer@123, provider@fixit.demo / Provider@123');
}

if (require.main === module) {
  main().catch((e) => { console.error(`Seeding failed: ${e.message}`); process.exitCode = 1; }).finally(() => mongoose.disconnect());
}
module.exports = { seedDemo };
