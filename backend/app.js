const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const sanitize = require('./middleware/sanitize');
const originCheck = require('./middleware/originCheck');
const { apiLimiter } = require('./middleware/rateLimit');
const { notFound, errorHandler } = require('./middleware/errorHandler');

const app = express();
app.disable('x-powered-by');
// Vercel sits in front of the app: trust it for the visitor's IP (rate limits) and https.
if (process.env.VERCEL) app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
        // The existing frontend uses onclick="..." attributes; without this every button stops working.
        scriptSrcAttr: ["'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net', 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'data:', 'https://cdn.jsdelivr.net', 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", 'https://cdn.jsdelivr.net'],
        objectSrc: ["'none'"],
        upgradeInsecureRequests: env.isProd ? [] : null,
      },
    },
  }),
);

app.use(
  '/api',
  cors({ origin: (origin, cb) => cb(null, !origin || env.allowedOrigins.includes(origin)), credentials: true }),
  apiLimiter,
  originCheck,
  express.json({ limit: '50kb' }),
  cookieParser(),
  sanitize,
);
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});
app.use('/api/v1', require('./routes'));
app.use('/api', notFound);

app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.use(errorHandler);

module.exports = app;
