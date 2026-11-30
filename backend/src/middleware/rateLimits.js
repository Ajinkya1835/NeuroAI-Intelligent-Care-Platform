// Rate limits. Signed-in traffic is limited per user (not per IP), so families or clinics that
// share one IP address do not block each other. Auth endpoints are limited per IP.
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const config = require('../config');

const base = { standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many requests. Please slow down and try again shortly.' } };
const perUser = (req) => (req.user ? `u:${req.user.id}` : `ip:${ipKeyGenerator(req.ip || '')}`);
const skip = () => config.isTest;

// 15-minute windows
const authLimiter = rateLimit({ ...base, windowMs: 15 * 60 * 1000, limit: 30, skip, message: { error: 'Too many attempts. Please wait a few minutes and try again.' } });
const apiLimiter = rateLimit({ ...base, windowMs: 15 * 60 * 1000, limit: 1500, keyGenerator: perUser, skip });
const aiLimiter = rateLimit({ ...base, windowMs: 60 * 60 * 1000, limit: 60, keyGenerator: perUser, skip, message: { error: 'The assistant is getting a lot of questions. Please try again in a little while.' } });

module.exports = { authLimiter, apiLimiter, aiLimiter };
