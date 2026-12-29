// Vercel entry point. Locally the app still starts from backend/server.js; this file is not used there.
const env = require('../backend/config/env');
const { connectDB } = require('../backend/config/db');
require('../backend/models');
const app = require('../backend/app');

// One connection is reused by every request this function instance handles.
let ready;
function connect() {
  ready ??= connectDB(env.MONGODB_URI).catch((err) => {
    ready = undefined; // try again on the next request
    throw err;
  });
  return ready;
}

module.exports = async (req, res) => {
  try {
    await connect();
  } catch (err) {
    console.error(`Could not connect to MongoDB: ${err.message}`);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: { code: 'DB_UNAVAILABLE', message: 'The database is unavailable. Please try again.' } }));
  }
  return app(req, res);
};
