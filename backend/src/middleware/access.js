// Access control. Every route that touches a child's data calls loadChild() with the id it is
// about to use, so the check and the query always use the same, validated value.
//
//   parent   -> must own the child (child.parentId)
//   therapist -> must be on the child's care team (child.grants)
//
// Unknown child and "not yours" both answer 404, so ids cannot be probed.
const mongoose = require('mongoose');
const config = require('../config');
const { Child } = require('../models');
const { HttpError, id } = require('../lib/http');

function accessFor(user, child) {
  const isParent = user.role === 'parent' && String(child.parentId) == user.id;
  const isTherapist = user.role === 'therapist' && (child.grants || []).some((g) => String(g) == user.id);
  return { isParent, isTherapist, allowed: isParent || isTherapist };
}

/**
 * Load a child the current user may access.
 * @param {object} opts { parentOnly, therapistOnly }
 */
async function loadChild(req, childId, opts = {}) {
  // ids from the database are ObjectIds; anything from a request must already be a string
  const cid = id(childId instanceof mongoose.Types.ObjectId ? String(childId) : childId, 'child id');
  const child = await Child.findById(cid).lean();
  const access = child ? accessFor(req.user, child) : { allowed: false };
  if (!access.allowed) throw new HttpError(404, 'Child not found, or you no longer have access.');
  if (opts.parentOnly && !access.isParent) throw new HttpError(403, "Only the child's parent can do this.");
  if (opts.therapistOnly && !access.isTherapist) throw new HttpError(403, "Only the child's therapist can do this.");
  child.timezone = child.timezone || config.defaultTimezone;
  req.child = child;
  req.access = access;
  return child;
}

/** Route middleware for /children/:childId/... paths. */
const childRoute = (opts) => (req, _res, next) => {
  loadChild(req, req.params.childId, opts).then(() => next(), next);
};

/** Load a document by id, then check access to the child it belongs to. */
async function loadOwned(req, Model, docId, opts = {}) {
  const doc = await Model.findById(id(docId)).lean();
  if (!doc) throw new HttpError(404, opts.notFound || 'Not found.');
  await loadChild(req, doc.childId, opts);
  return doc;
}

/** Everyone on the child's team: { parentId, therapistIds, all } */
function teamOf(child) {
  const parentId = String(child.parentId);
  const therapistIds = (child.grants || []).map(String);
  return { parentId, therapistIds, all: [parentId, ...therapistIds] };
}

module.exports = { accessFor, loadChild, childRoute, loadOwned, teamOf };
