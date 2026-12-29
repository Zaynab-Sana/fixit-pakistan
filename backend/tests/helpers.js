// Shared test setup. Each test file gets its own throw-away database, dropped before and after.
function setup(dbName) {
  const uri = new URL(process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/fixit_test?replicaSet=rs0');
  if (!uri.pathname.includes('test')) throw new Error('Test database name must contain "test".');
  uri.pathname = `${uri.pathname}_${dbName}`;
  Object.assign(process.env, {
    NODE_ENV: 'test', MONGODB_URI: String(uri),
    JWT_SECRET: 'test-secret-test-secret-test-secret-123', APP_URL: 'http://localhost:5000',
  });
}

async function start() {
  const mongoose = require('mongoose');
  const { connectDB } = require('../config/db');
  require('../models');
  const app = require('../app');
  await mongoose.connect(process.env.MONGODB_URI);
  await mongoose.connection.dropDatabase();
  await connectDB(process.env.MONGODB_URI);
  const server = app.listen(0);
  const url = `http://127.0.0.1:${server.address().port}/api/v1`;

  // A client keeps its own login cookie, like a separate browser.
  const client = () => {
    let cookie = '';
    const call = async (method, path, body) => {
      const res = await fetch(url + path, {
        method,
        headers: { ...(body && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }) },
        body: body && JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      const text = await res.text();
      const json = res.headers.get('content-type')?.includes('json');
      return { status: res.status, body: json ? JSON.parse(text) : text, headers: res.headers };
    };
    return Object.fromEntries(['get', 'post', 'put', 'patch', 'delete'].map((m) => [m, (p, b) => call(m.toUpperCase(), p, b)]));
  };

  const stop = async () => {
    server.close();
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  };
  return { client, stop };
}
module.exports = { setup, start };
