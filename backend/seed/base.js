// Starter data so the site is usable: the 12 original categories and the three demo accounts.
// Safe to run again: existing records are left alone. The full demo dataset comes in Phase 7.
const env = require('../config/env');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const M = require('../models');
const auth = require('../services/authService');

const CATEGORIES = [
  ['AC & HVAC', 'snow', 'Installation, gas refill and servicing'],
  ['Electrical', 'lightning-charge', 'Wiring, fittings and fault repair'],
  ['Plumbing', 'droplet', 'Leaks, taps, geysers and drains'],
  ['Carpentry', 'hammer', 'Doors, furniture and fittings'],
  ['Home Cleaning', 'stars', 'Deep cleaning for rooms and kitchens'],
  ['Appliance Repair', 'tv', 'Washing machines, fridges and ovens'],
  ['Painting', 'palette', 'Interior and exterior repainting'],
  ['Pest Control', 'bug', 'Safe treatment for common pests'],
  ['Solar Services', 'sun', 'Panels, inverters and system checks'],
  ['CCTV & Security', 'camera-video', 'Cameras, alarms and access control'],
  ['Water Filter', 'moisture', 'RO filters and cartridge changes'],
  ['General Handyman', 'wrench', 'Small repairs and odd jobs'],
];

async function account(email, name, role, password) {
  return (
    (await M.User.findOne({ email })) ||
    M.User.create({ name, email, role, city: 'Lahore', passwordHash: await auth.hashPassword(password), isDemo: true })
  );
}

async function seedBase() {
  for (const [name, icon, description] of CATEGORIES) {
    if (!(await M.ServiceCategory.exists({ name }))) await M.ServiceCategory.create({ name, icon, description, builtIn: true, isDemo: true });
  }
  await account('admin@fixit.demo', 'Admin', 'admin', 'Admin@123');
  await account('customer@fixit.demo', 'Sara Customer', 'customer', 'Customer@123');
  const user = await account('provider@fixit.demo', 'Muhammad Ali', 'provider', 'Provider@123');
  if (!(await M.ProviderProfile.exists({ user: user._id }))) {
    const category = await M.ServiceCategory.findOne({ name: 'AC & HVAC' });
    const profile = new M.ProviderProfile({
      user: user._id, displayName: user.name, category: category._id, city: 'Lahore', neighbourhood: 'DHA',
      basePrice: 1500, experienceYears: 7, skills: ['gas refill', 'installation', 'inverter AC'], status: 'Approved', isDemo: true,
    });
    profile.searchText = auth.searchText(profile, category.name);
    await profile.save();
    await M.Availability.create({ provider: profile._id, isDemo: true });
    await M.Service.create([
      { provider: profile._id, name: 'AC & HVAC repair', price: 1500, minutes: 60, isDemo: true },
      { provider: profile._id, name: 'AC & HVAC inspection', price: 900, minutes: 30, isDemo: true },
    ]);
  }
}

if (require.main === module) {
  if (env.isProd) {
    console.error('Demo accounts have public passwords, so seeding is disabled in production.');
    process.exit(1);
  }
  connectDB(env.MONGODB_URI)
    .then(seedBase)
    .then(() => console.log('Starter data ready. Demo sign-ins are on the sign-in page.'))
    .catch((e) => { console.error(`Seeding failed: ${e.message}`); process.exitCode = 1; })
    .finally(() => mongoose.disconnect());
}
module.exports = { seedBase };
