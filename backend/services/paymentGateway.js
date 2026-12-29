// SIMULATED gateway for the university demo: no money moves and no account details are collected.
// To integrate a real gateway, replace charge() and keep the same return shape. A real one must
// also confirm payments through a signed server callback, never a flag sent by the browser.
const crypto = require('crypto');

async function charge({ simulateFailure }) {
  return { success: !simulateFailure, reference: `SIM-${crypto.randomUUID()}` };
}
module.exports = { name: 'simulated', charge };
