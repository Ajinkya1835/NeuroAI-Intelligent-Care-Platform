// HTTP error type + request validation with zod.
const { z } = require('zod');
const express = require('express');
const { DAY_RE } = require('./dates');

function asyncHandler(fn) {
  if (typeof fn !== 'function' || fn.length > 3) return fn;
  return function wrapped(req, res, next) {
    try {
      Promise.resolve(fn(req, res, next)).catch(next);
    } catch (err) {
      next(err);
    }
  };
}

/** Express Router whose handlers automatically forward async rejections to next(err). */
function createRouter() {
  const router = express.Router();
  for (const method of ['use', 'all', 'get', 'post', 'put', 'patch', 'delete']) {
    const orig = router[method].bind(router);
    router[method] = (...args) => orig(...args.map((a) => (typeof a === 'function' ? asyncHandler(a) : a)));
  }
  return router;
}

class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

const badRequest = (msg) => new HttpError(400, msg);
const forbidden = (msg = 'You do not have permission to do this.') => new HttpError(403, msg);
const notFound = (msg = 'Not found.') => new HttpError(404, msg);

// IDs must be plain 24-hex strings. Objects, arrays and numbers are rejected before they can
// reach a database query (this closes the object-shaped-id bypass from the v1 audit).
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'must be a valid id');
const dayKey = z.string().regex(DAY_RE, 'must be a date like 2026-01-31');
const text = (max, min = 0) => z.string().trim().min(min).max(max);
const optionalText = (max) => z.string().trim().max(max).optional().default('');
const stringList = (maxItems, maxLen) => 
  z.array(z.string().trim().max(maxLen)).max(maxItems).transform((list) => [...new Set(list.filter(Boolean))]);

function formatIssues(error) {
  const issue = error.issues && error.issues[0];
  if (!issue) return 'Invalid request.';
  const where = issue.path && issue.path.length ? `${issue.path.join('.')}: ` : '';
  return `${where}${issue.message}`;
}

/** Parse `data` with `schema` or throw a 400 with a readable message. */
function parse(schema, data) {
  const result = schema.safeParse(data);
  if (!result.success) throw new HttpError(400, formatIssues(result.error));
  return result.data;
}

const id = (value, label = 'id') => {
  const r = objectId.safeParse(value);
  if (!r.success) throw new HttpError(400, `Invalid ${label}.`);
  return r.data;
};

module.exports = { z, HttpError, badRequest, forbidden, notFound, objectId, dayKey, text, optionalText, stringList, parse, id, asyncHandler, createRouter };
