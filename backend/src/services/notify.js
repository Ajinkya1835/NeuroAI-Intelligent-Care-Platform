// In-app notifications for the care team. Failures are logged and never break the request
// that caused them.
const { Notification } = require('../models');
const { teamOf } = require('../middleware/access');

async function notify(userIds, data) {
  const ids = [...new Set((userIds || []).map(String))].filter(Boolean);
  if (!ids.length) return;
  try {
    await Notification.insertMany(ids.map((userId) => ({
      userId, childId: data.childId, type: data.type, title: String(data.title).slice(0, 160),
      body: String(data.body || '').slice(0, 400), link: data.link || '', createdAt: data.createdAt || new Date()
    })));
  } catch (e) {
    console.warn('[notify] could not create notification:', e.message);
  }
}

/** Notify everyone on the child's care team except the person who acted. */
function notifyTeam(req, child, data, { only } = {}) {
  const team = teamOf(child);
  let targets = only === 'parent' ? [team.parentId] : only === 'therapists' ? team.therapistIds : team.all;
  targets = targets.filter((uid) => uid !== req.user.id);
  return notify(targets, { childId: child._id, ...data });
}

module.exports = { notify, notifyTeam };
