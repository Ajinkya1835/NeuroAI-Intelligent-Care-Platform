// npm run seed:demo
// Creates the 2 demo accounts if they are missing and tops up their sample data.
// Safe to run any time: it never duplicates, overwrites or deletes anything.
const config = require('../config');
const { connect, ensureIndexes, mongoose } = require('../db');
const { ensureDemo } = require('./demo');

(async () => {
  await connect(config.mongoUri);
  await ensureIndexes();
  const res = await ensureDemo();
  console.log(`Demo ready. Parent: ${res.parent} Therapist: ${res.therapist} Children: ${res.children.join(', ')}`);
  console.log('Password: the value of SEED_PASSWORD (default "password123") for accounts created by this script.');
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
