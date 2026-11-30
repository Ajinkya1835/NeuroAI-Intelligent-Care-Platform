// Express application (no network listener here, so tests can use it directly).
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const config = require('./config');
const { requireAuth } = require('./middleware/auth');
const { apiLimiter } = require('./middleware/rateLimits');
const { notFoundHandler, errorHandler } = require('./middleware/errors');
const auth = require('./routes/auth');

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);
  // 'simple' query parser, so ?id[x]=1 is a plain string key, never an object
  app.set('query parser', 'simple');

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'same-site' } }));
  app.use(cors({ origin: config.corsOrigins, exposedHeaders: ['Content-Disposition'] }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1, version: '2.0.0' }));

  app.use('/api', auth.publicRouter);
  app.use('/api', requireAuth, apiLimiter);
  app.use('/api', auth.router);
  app.use('/api', require('./routes/children'));
  app.use('/api', require('./routes/episodes'));
  app.use('/api', require('./routes/routines'));
  app.use('/api', require('./routes/checkins'));
  app.use('/api', require('./routes/team'));
  app.use('/api', require('./routes/therapy'));
  app.use('/api', require('./routes/activities'));
  app.use('/api', require('./routes/insights'));
  app.use('/api', require('./routes/learning'));
  app.use('/api', require('./routes/teaching'));
  app.use('/api', require('./routes/misc'));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
