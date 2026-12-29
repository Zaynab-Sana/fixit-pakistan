const env = require('./config/env');
const { connectDB } = require('./config/db');
require('./models');
const app = require('./app');

async function start() {
  try {
    await connectDB(env.MONGODB_URI);
  } catch (err) {
    console.error(`Could not connect to MongoDB: ${err.message}`);
    console.error('Check MONGODB_URI in backend/.env and the Network Access list in Atlas.');
    process.exit(1);
  }
  const server = app.listen(env.PORT, (err) => {
    if (err) {
      console.error(err.code === 'EADDRINUSE' ? `Port ${env.PORT} is already in use. Change PORT in .env.` : err.message);
      process.exit(1);
    }
    console.log(`MongoDB connected. FixIt Pakistan running at http://localhost:${env.PORT}`);
  });
  process.on('SIGINT', () => server.close(() => process.exit(0)));
}
start();
