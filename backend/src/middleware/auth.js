// Authentication: bearer JWT only (no tokens in URLs). Each token carries the user's
// tokenVersion, so "sign out everywhere", password changes and resets revoke old tokens.
const jwt = require('jsonwebtoken');
const config = require('../config');
const { User } = require('../models');
const { HttpError } = require('../lib/http');

function signToken(user) {
  return jwt.sign(
    { sub: String(user._id), role: user.role, tv: user.tokenVersion || 0 },
    config.jwtSecret,
    { expiresIn: config.jwtTtl, algorithm: 'HS256' }
  );
}

const publicUser = (u) => ({
  id: String(u._id), name: u.name, email: u.email, role: u.role,
  timezone: u.timezone || config.defaultTimezone, createdAt: u.createdAt || null
});

async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) throw new HttpError(401, 'Please log in.');
    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    } catch {
      throw new HttpError(401, 'Your session has expired. Please log in again.');
    }
    const user = await User.findById(payload.sub).select('name email role timezone tokenVersion createdAt').lean();
    if (!user || (user.tokenVersion || 0) !== (payload.tv || 0)) {
      throw new HttpError(401, 'Your session has ended. Please log in again.');
    }
    req.user = publicUser(user);
    next();
  } catch (error) {
    next(error);
  }
}

const requireRole = (role) => (req, _res, next) => {
  if (req.user.role !== role) {
    throw new HttpError(403, role === 'parent' ? 'Only parents can do this.' : 'Only therapists can do this.');
  }
  next();
};

module.exports = { signToken, publicUser, requireAuth, requireRole };
