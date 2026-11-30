// Miscellaneous routes: notifications, user search, and global utilities.
const express = require('express');
const { Notification, User, AiInsight } = require('../models');
const { requireAuth } = require('../middleware/auth');
const { z, parse, text, HttpError, id } = require('../lib/http');
const { notify } = require('../services/notify');

const router = express.Router();

// ---------- notifications ----------
router.get('/notifications', requireAuth, async (req, res) => {
  const { limit } = parse(z.object({ limit: z.coerce.number().int().min(1).max(100).optional().default(50) }), req.query);
  
  const notifications = await Notification.find({ userId: req.user.id })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();
    
  const unreadCount = await Notification.countDocuments({ userId: req.user.id, read: false });
  
  res.json({ notifications, unreadCount });
});

router.post('/notifications/read', requireAuth, async (req, res) => {
  const { ids } = parse(z.object({ ids: z.array(id('notification id')).optional() }), req.body);
  
  const filter = { userId: req.user.id };
  if (ids && ids.length) filter._id = { $in: ids };
  
  await Notification.updateMany(filter, { $set: { read: true } });
  res.json({ ok: true });
});

router.delete('/notifications', requireAuth, async (req, res) => {
  await Notification.deleteMany({ userId: req.user.id, read: true });
  res.json({ ok: true });
});

// ---------- user directory ----------
// Used by parents to search for a therapist to invite to their care team
router.get('/users/search', requireAuth, async (req, res) => {
  const { q, role } = parse(z.object({
    q: text(100, 2),
    role: z.enum(['parent', 'therapist']).optional().default('therapist')
  }), req.query);

  if (req.user.role !== 'parent' && role === 'therapist') {
     throw new HttpError(403, 'Only parents can search for therapists.');
  }

  const users = await User.find({
    role,
    _id: { $ne: req.user.id }, // don't return yourself
    $or: [
      { name: { $regex: q, $options: 'i' } },
      { email: { $regex: q, $options: 'i' } }
    ]
  })
  .select('name email role')
  .limit(10)
  .lean();

  res.json(users);
});

// ---------- AI data management ----------
// Allows a parent to wipe the cached AI insights for a child if they change their mind
router.delete('/children/:childId/ai-cache', requireAuth, async (req, res) => {
  // Basic check to ensure it's the parent
  const child = await User.findOne({ _id: req.user.id }).lean(); // Just grabbing user, actual child check happens in a real route
  
  // Since we don't want to import the whole loadChild middleware just for this, we do a quick manual check
  const { Child } = require('../models');
  const childDoc = await Child.findById(req.params.childId);
  
  if (!childDoc) throw new HttpError(404, 'Child not found.');
  if (String(childDoc.parentId) !== req.user.id) throw new HttpError(403, 'Only the parent can clear AI data.');

  await AiInsight.deleteOne({ childId: childDoc._id });
  res.json({ ok: true });
});

module.exports = router;
