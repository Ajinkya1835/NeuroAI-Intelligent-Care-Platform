const models = require('../models');
const { Child, RoutineLog } = models;
const { deleteUpload } = require('../db');

async function deleteChildren(ids) {
  const list = Array.isArray(ids) ? ids : ids ? [ids] : [];
  if (!list.length) return { children: 0 };
  const routines = await models.Routine.find({ childId: { $in: list } }).select('_id').lean();
  const submissions = await models.TeachingSubmission.find({ childId: { $in: list } }).select('fileId').lean();
  for (const t of submissions) if (t.fileId) await deleteUpload(t.fileId);
  await RoutineLog.deleteMany({ $or: [{ routineId: { $in: routines.map((r) => r._id) } }, { childId: { $in: list } }] });
  for (const name of models.CHILD_COLLECTIONS) {
    if (name === 'RoutineLog') continue;
    await models[name].deleteMany({ childId: { $in: list } });
  }
  const res = await Child.deleteMany({ _id: { $in: list } });
  return { children: res.deletedCount || 0 };
}

/** Permanently delete a user. Parents take their children with them; therapists leave care teams. */
async function deleteUser(user) {
  const { Child, LearningProgress, Notification, User } = models;
  if (user.role === 'parent') {
    const kids = await Child.find({ parentId: user._id }).select('_id').lean();
    await deleteChildren(kids.map((k) => k._id));
    await LearningProgress.deleteMany({ parentId: user._id });
  } else {
    await Child.updateMany({ grants: user._id }, { $pull: { grants: user._id } });
  }
  await Notification.deleteMany({ userId: user._id });
  await User.deleteOne({ _id: user._id });
}

module.exports = { deleteChildren, deleteUser };
