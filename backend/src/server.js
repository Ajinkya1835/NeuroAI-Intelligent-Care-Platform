// Entry point: connect to MongoDB, apply pending one-time migrations, then start the API.
const config = require('./config');
const { connect, ensureIndexes, mongoose } = require('./db');
const { runMigrations } = require('./migrations/runner');
const { createApp } = require('./app');
const ai = require('./services/ai');

async function main() {
  await connect(config.mongoUri);
  console.log(`[db] connected to ${config.mongoUri.replace(/\/\/[^@]*@/, '//***@')}`);
  if (config.runMigrations) await runMigrations();
  else console.log('[migrate] RUN_MIGRATIONS=false, skipping one-time migrations');
  await ensureIndexes();

  const server = createApp().listen(config.port, () => {
    console.log(`[api] NeuroAI backend on http://localhost:${config.port} (${config.isProd ? 'production' : 'development'})`);
    console.log(`[api] AI: ${ai.available() ? `OpenRouter ${config.ai.model}${config.ai.allowDataCollection ? '' : ', no-data-retention providers only'}` : 'not configured (rule-based insights only)'}`);
  });

  const shutdown = (signal) => {
    console.log(`[api] ${signal} received, shutting down`);
    server.close(() => mongoose.disconnect().finally(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('[startup] failed:', err.message);
  process.exit(1);
});
