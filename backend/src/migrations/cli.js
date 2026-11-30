// npm run migrate         apply pending one-time migrations now (the server also does this on start)
// npm run migrate:status  list migrations and when they were applied
const config = require('../config');
const { connect, ensureIndexes, mongoose } = require('../db');
const { runMigrations, status } = require('./runner');

(async () => {
  await connect(config.mongoUri);
  if (process.argv.includes('--status')) {
    for (const m of await status()) console.log(`${m.appliedAt ? 'applied ' + m.appliedAt.toISOString() : 'PENDING       '} ${m.id} ${m.description}`);
  } else {
    const res = await runMigrations();
    await ensureIndexes();
    console.log(res.applied.length ? `Applied: ${res.applied.join(', ')}` : 'Nothing to apply.');
  }
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
