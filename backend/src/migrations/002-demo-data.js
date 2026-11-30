// Demo data for testing: exactly 2 demo accounts.
//   1. Permanently removes the 4 extra v1 demo families (may.parker, neha.mehta, imran.khan,
//      divya.nair @example.com) and their children. Nothing else is deleted.
//   2. Keeps goon@example.com (parent) and dr.ajinkya@neurocare.com (therapist) with all their
//      existing data, and adds sample data for the v2 features (see src/seed/demo.js).
// Step 2 is skipped when DEMO_DATA=false (the default in production).
const { ensureDemo, removeLegacyDemoFamilies } = require('../seed/demo');

module.exports = {
  id: '2026-11-002-demo-data',
  description: 'Keep 2 demo accounts (parent + therapist) with sample data for every feature',
  critical: false,
  async up({ config, log }) {
    const removed = await removeLegacyDemoFamilies((...a) => log.log('[migrate]', ...a));
    if (!config.demoData) {
      log.log('[migrate] DEMO_DATA is off: demo accounts not created (run `npm run seed:demo` to add them later)');
      return { legacyFamiliesRemoved: removed, demo: 'skipped (DEMO_DATA=false)' };
    }
    const demo = await ensureDemo({ log: (...a) => log.log('[migrate]', ...a) });
    return { legacyFamiliesRemoved: removed, demo };
  }
};
