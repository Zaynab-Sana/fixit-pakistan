const env = require('../config/env');

// There is no email service in this university demo. In development the link is printed
// in the server terminal. Replace this function to send real email.
const outbox = []; // read by automated tests only

async function sendPasswordReset(email, link) {
  if (env.isTest) outbox.push({ email, link });
  else if (!env.isProd) console.log(`\n[DEMO EMAIL] Password reset for ${email}:\n${link}\n(valid for 30 minutes)\n`);
  else console.warn('Password reset requested but no email service is configured.');
}
module.exports = { sendPasswordReset, outbox };
