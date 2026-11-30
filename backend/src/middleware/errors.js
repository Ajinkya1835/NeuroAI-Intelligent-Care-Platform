const multer = require('multer');
const config = require('../config');
const { HttpError } = require('../lib/http');

function notFoundHandler(_req, res) {
  res.status(404).json({ error: 'Not found.' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, _next) {
  if (res.headersSent) return res.end();
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, ...(err.extra || {}) });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That request is too large.' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request body is not valid JSON.' });
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'That file is over 8 MB.' : 'Upload failed.' });
  }
  if (err.name === 'ValidationError') {
    const first = Object.values(err.errors || {})[0];
    return res.status(400).json({ error: first ? first.message : 'Invalid data.' });
  }
  if (err.name === 'CastError') return res.status(400).json({ error: `Invalid value for ${err.path || 'a field'}.` });
  if (err.code === 11000) return res.status(409).json({ error: 'That already exists.' });
  if (!config.isTest) console.error(`[error] ${req.method} ${req.originalUrl}:`, err);
  res.status(500).json({ error: config.isProd ? 'Something went wrong. Please try again.' : err.message });
}

module.exports = { notFoundHandler, errorHandler };
