const boolean = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback;
  return /^(1|true|yes|on)$/i.test(String(value));
};
const timezone = process.env.DEFAULT_TIMEZONE || 'UTC';
function isValidTimezone(value) {
  try { new Intl.DateTimeFormat('en', { timeZone: value }).format(); return true; }
  catch { return false; }
}
if (!isValidTimezone(timezone)) throw new Error('DEFAULT_TIMEZONE must be a valid IANA timezone.');
const jwtSecret = process.env.JWT_SECRET || (process.env.NODE_ENV === 'test' ? 'test-secret'.padEnd(48, 'x') : '');
if (jwtSecret.length < 32) throw new Error('JWT_SECRET must be set to at least 32 characters.');
const origins = (process.env.CORS_ORIGIN || 'http://localhost:3000').split(',').map((x) => x.trim()).filter(Boolean);
const maxUploadMb = Number(process.env.MAX_UPLOAD_MB || 10);
if (!Number.isFinite(maxUploadMb) || maxUploadMb < 1 || maxUploadMb > 25) throw new Error('MAX_UPLOAD_MB must be between 1 and 25.');
const config = {
  port: Number(process.env.PORT || 5000),
  mongoUri: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/neuroai',
  jwtSecret,
  jwtTtl: process.env.JWT_TTL || '7d',
  defaultTimezone: timezone,
  isValidTimezone,
  isTest: process.env.NODE_ENV === 'test',
  isProd: process.env.NODE_ENV === 'production',
  demoData: boolean(process.env.DEMO_DATA, process.env.NODE_ENV !== 'production'),
  runMigrations: boolean(process.env.RUN_MIGRATIONS, true),
  allowSignup: boolean(process.env.ALLOW_SIGNUP, true),
  showResetLinks: boolean(process.env.SHOW_RESET_LINKS, process.env.NODE_ENV !== 'production'),
  trustProxy: process.env.TRUST_PROXY ? Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY : false,
  corsOrigins: origins,
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  uploads: { maxBytes: maxUploadMb * 1024 * 1024, mimes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] },
  ai: {
    key: process.env.OPENROUTER_API_KEY || '',
    model: process.env.OPENROUTER_MODEL || 'openrouter/auto',
    url: process.env.OPENROUTER_URL || 'https://openrouter.ai/api/v1/chat/completions',
    timeoutMs: Number(process.env.AI_TIMEOUT_MS || 20000),
    allowDataCollection: boolean(process.env.AI_ALLOW_DATA_COLLECTION, false)
  }
};
if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) throw new Error('PORT must be a valid TCP port.');
if (!Number.isFinite(config.ai.timeoutMs) || config.ai.timeoutMs < 1000) throw new Error('AI_TIMEOUT_MS must be at least 1000.');

module.exports = config;
