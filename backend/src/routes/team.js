// Care-team notes (shared or therapist-only) and the child's contact list.
const express = require('express');
const { Note, Contact } = require('../models');
const { childRoute, loadOwned } = require('../middleware/access');
const { z, parse, text, optionalText, HttpError } = require('../lib/http');
const { visibleNotesFilter } = require('../services/profile');
const { notifyTeam } = require('../services/notify');

const router = express.Router();

// ---------- notes ----------
// visibility 'team'    -> parent + all therapists
// visibility 'private' -> therapists on the care team only (never shown to the parent, never exported)
router.get('/children/:childId/notes', childRoute(), async (req, res) => {
  const { visibility } = parse(z.object({ visibility: z.enum(['team', 'private']).optional() }), req.query);
  const filter = { childId: req.child._id, ...visibleNotesFilter(req.user) };
  if (visibility === 'private' && req.access.isTherapist) filter.visibility = 'private';
  if (visibility === 'team') filter.visibility = { $ne: 'private' };
  res.json(await Note.find(filter).sort({ ts: -1 }).limit(200).lean());
});

router.post('/children/:childId/notes', childRoute(), async (req, res) => {
  const body = parse(z.object({ text: text(4000, 1), visibility: z.enum(['team', 'private']).optional().default('team') }), req.body);
  if (body.visibility === 'private' && !req.access.isTherapist) throw new HttpError(403, 'Only therapists can write private notes.');
  
  const note = await Note.create({
    childId: req.child._id, authorId: req.user.id, author: req.user.name,
    authorRole: req.user.role === 'therapist' ? 'Therapist' : 'Parent', visibility: body.visibility, text: body.text
  });
  
  await notifyTeam(req, req.child, {
    type: 'note', title: `${req.user.name} added a ${body.visibility === 'private' ? 'private ' : ''}note about ${req.child.name}`,
    body: body.text.slice(0, 140), link: '/team'
  });
  
  res.status(201).json(note);
});

router.delete('/children/:childId/notes/:noteId', childRoute(), async (req, res) => {
  const note = await loadOwned(req, Note, req.params.noteId, { notFound: 'Note not found.' });
  if (String(note.authorId) !== req.user.id && !req.access.isParent) throw new HttpError(403, 'You can only delete your own notes.');
  await Note.deleteOne({ _id: note._id });
  res.json({ ok: true });
});

// ---------- contacts ----------
router.get('/children/:childId/contacts', childRoute(), async (req, res) => {
  res.json(await Contact.find({ childId: req.child._id }).sort({ role: 1, name: 1 }).lean());
});

router.post('/children/:childId/contacts', childRoute({ parentOnly: true }), async (req, res) => {
  const body = parse(z.object({ name: text(120, 1), role: optionalText(80), phone: optionalText(40), email: z.string().trim().toLowerCase().email().optional().or(z.literal('')), notes: optionalText(500) }), req.body);
  const contact = await Contact.create({ ...body, childId: req.child._id });
  res.status(201).json(contact);
});

router.patch('/children/:childId/contacts/:contactId', childRoute({ parentOnly: true }), async (req, res) => {
  const body = parse(z.object({ name: text(120, 1).optional(), role: optionalText(80).optional(), phone: optionalText(40).optional(), email: z.string().trim().toLowerCase().email().optional().or(z.literal('')), notes: optionalText(500).optional() }), req.body);
  const contact = await Contact.findOneAndUpdate({ _id: req.params.contactId, childId: req.child._id }, { $set: body }, { new: true, runValidators: true }).lean();
  if (!contact) throw new HttpError(404, 'Contact not found.');
  res.json(contact);
});

router.delete('/children/:childId/contacts/:contactId', childRoute({ parentOnly: true }), async (req, res) => {
  await Contact.deleteOne({ _id: req.params.contactId, childId: req.child._id });
  res.json({ ok: true });
});

module.exports = router;
