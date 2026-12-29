const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const env = require('../config/env');
const { User, ProviderProfile, ServiceCategory, Service, Availability } = require('../models');
const { notifyAdmins } = require('./notificationService');
const mail = require('./mailService');
const HttpError = require('../utils/httpError');
const { norm, escapeRegex } = require('../utils/text');

const ROUNDS = env.isTest ? 4 : 12;
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', ROUNDS);
const RESET_MINUTES = 30;

const hashPassword = (p) => bcrypt.hash(p, ROUNDS);
const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
const searchText = (p, categoryName) =>
  norm([p.displayName, categoryName, p.city, p.neighbourhood, ...(p.skills || [])].join(' '));

const emailTaken = () =>
  new HttpError(409, 'That email is already registered.', 'EMAIL_TAKEN', { email: 'That email is already registered.' });

async function createUser(data, role, session) {
  if (await User.exists({ email: data.email }).session(session)) throw emailTaken();
  const [user] = await User.create(
    [{ name: data.name, email: data.email, city: data.city, phone: data.phone, role, passwordHash: await hashPassword(data.password) }],
    { session },
  );
  return user;
}

const registerCustomer = (data) => createUser(data, 'customer', null);

async function registerProvider(data) {
  const category = await ServiceCategory.findOne({
    name: new RegExp(`^${escapeRegex(data.category)}$`, 'i'),
    active: true,
  });
  if (!category) throw new HttpError(400, 'Choose a valid service category.', 'VALIDATION_ERROR', { category: 'Unknown category.' });

  // All records are created together or not at all (needs a replica set; Atlas is one).
  return mongoose.connection.transaction(async (session) => {
    const user = await createUser(data, 'provider', session);
    const profile = new ProviderProfile({
      user: user._id,
      displayName: user.name,
      category: category._id,
      city: data.city,
      neighbourhood: data.neighbourhood,
      basePrice: data.basePrice,
      experienceYears: data.experienceYears,
      bio: data.bio,
    });
    profile.searchText = searchText(profile, category.name);
    await profile.save({ session });
    await Availability.create([{ provider: profile._id }], { session });
    // Same two starter services the original frontend generated.
    await Service.create(
      [
        { provider: profile._id, name: `${category.name} repair`, price: data.basePrice, minutes: 60 },
        { provider: profile._id, name: `${category.name} inspection`, price: Math.max(200, Math.round((data.basePrice * 0.6) / 50) * 50), minutes: 30 },
      ],
      { session, ordered: true },
    );
    await notifyAdmins(`New provider application: ${user.name}`, 'provider', session);
    return user;
  });
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  // Compare even for unknown emails so response time does not reveal which emails exist.
  const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
  if (!user || !ok) throw new HttpError(401, 'Wrong email or password.', 'BAD_CREDENTIALS');
  if (user.suspended) throw new HttpError(403, 'This account is suspended.', 'SUSPENDED');
  return user;
}

async function describe(user) {
  const out = { user: user.toPublic(), provider: null };
  if (user.role === 'provider') {
    const p = await ProviderProfile.findOne({ user: user._id }).populate('category', 'name');
    if (p) {
      out.provider = {
        id: String(p._id),
        status: p.status,
        statusReason: p.statusReason,
        category: p.category?.name,
        city: p.city,
        neighbourhood: p.neighbourhood,
        basePrice: p.basePrice,
        experienceYears: p.experienceYears,
        bio: p.bio,
        availableNow: p.availableNow,
      };
    }
  }
  return out;
}

async function updateMe(user, changes) {
  user.set(changes);
  await user.save();
  if (user.role === 'provider') {
    const p = await ProviderProfile.findOne({ user: user._id }).populate('category', 'name');
    if (p) {
      if (changes.name) p.displayName = user.name;
      if (changes.city && changes.city !== p.city) Object.assign(p, { city: user.city, neighbourhood: '' });
      p.searchText = searchText(p, p.category?.name);
      await p.save();
    }
  }
  return describe(user);
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new HttpError(400, 'Your current password is wrong.', 'BAD_PASSWORD', { currentPassword: 'Wrong password.' });
  }
  user.passwordHash = await hashPassword(newPassword);
  user.tokenVersion += 1; // signs out every other session
  user.resetTokenHash = undefined;
  user.resetExpires = undefined;
  await user.save();
  return user;
}

async function forgotPassword(email) {
  const user = await User.findOne({ email, suspended: false });
  if (!user) return;
  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne(
    { _id: user._id },
    { resetTokenHash: sha256(token), resetExpires: new Date(Date.now() + RESET_MINUTES * 60000) },
  );
  // The token sits after "#", so it is never sent to any server in a page request.
  await mail.sendPasswordReset(user.email, `${env.APP_URL.replace(/\/$/, '')}/#reset/${token}`);
}

async function resetPassword({ token, password }) {
  // One atomic update, so a link cannot be used twice.
  const done = await User.findOneAndUpdate(
    { resetTokenHash: sha256(token), resetExpires: { $gt: new Date() } },
    {
      $set: { passwordHash: await hashPassword(password) },
      $unset: { resetTokenHash: 1, resetExpires: 1 },
      $inc: { tokenVersion: 1 },
    },
  );
  if (!done) throw new HttpError(400, 'This reset link is invalid or has expired.', 'BAD_RESET_TOKEN');
}

const endSessions = (userId) => User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });

module.exports = {
  hashPassword, searchText, registerCustomer, registerProvider, login, describe, updateMe,
  changePassword, forgotPassword, resetPassword, endSessions,
};
