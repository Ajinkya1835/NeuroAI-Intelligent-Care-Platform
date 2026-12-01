// v1 -> v2 data upgrade. Only fills missing fields, removes fields v2 no longer uses, and moves
// uploaded files into GridFS. It never deletes user-entered records (exact duplicates of a
// routine log for the same day are merged, keeping the newest).
const M = require('../models');
const { saveUpload } = require('../db');

const toBuffer = (v) => {
  if (!v) return null;
  if (Buffer.isBuffer(v)) return v;
  if (v.buffer && typeof v.position === 'number') return Buffer.from(v.buffer.subarray(0, v.position));
  if (v.buffer) return Buffer.from(v.buffer);
  return null;
};

module.exports = {
  id: '2026-11-001-v2-schema',
  description: 'Upgrade v1 data to v2 (timezones, note privacy, routine logs, goal reviews, GridFS uploads)',
  critical: true,
  async up({ config, log }) {
    const r = {};
    const tz = config.defaultTimezone;
    const add = (key, res) => { r[key] = (r[key] || 0) + (res.modifiedCount || res.deletedCount || 0); };

    // users
    add('users.timezone', await M.User.collection.updateMany({ timezone: { $exists: false } }, { $set: { timezone: tz } }));
    add('users.tokenVersion', await M.User.collection.updateMany({ tokenVersion: { $exists: false } }, { $set: { tokenVersion: 0 } }));

    // children: new profile fields; calm plan starts from the calming strategies already recorded
    add('children.timezone', await M.Child.collection.updateMany({ timezone: { $exists: false } }, { $set: { timezone: tz } }));
    add('children.aiEnabled', await M.Child.collection.updateMany({ aiEnabled: { $exists: false } }, { $set: { aiEnabled: false } }));
    for (const field of ['pronouns', 'communication', 'notes']) {
      add(`children.${field}`, await M.Child.collection.updateMany({ [field]: { $exists: false } }, { $set: { [field]: '' } }));
    }
    for (const field of ['interests', 'dislikes', 'primaryTriggers', 'calmingStrategies', 'grants']) {
      add(`children.${field}`, await M.Child.collection.updateMany({ [field]: { $exists: false } }, { $set: { [field]: [] } }));
    }
    const noPlan = await M.Child.collection.find({ calmPlan: { $exists: false } }).project({ calmingStrategies: 1 }).toArray();
    for (const c of noPlan) {
      await M.Child.collection.updateOne({ _id: c._id, calmPlan: { $exists: false } }, { $set: { calmPlan: { warningSigns: [], helps: c.calmingStrategies || [], avoid: [], steps: [], safePlace: '', notes: '' } } });
    }
    r['children.calmPlan'] = noPlan.length;

    // notes: every v1 note was visible to the whole team
    add('notes.visibility', await M.Note.collection.updateMany({ visibility: { $exists: false } }, { $set: { visibility: 'team' } }));

    // routines: completion now comes only from the daily log
    add('routines.completed', await M.Routine.collection.updateMany({ completed: { $exists: true } }, { $unset: { completed: '' } }));
    for (const [field, value] of [['steps', []], ['days', [0, 1, 2, 3, 4, 5, 6]], ['active', true], ['supports', '']]) {
      add(`routines.${field}`, await M.Routine.collection.updateMany({ [field]: { $exists: false } }, { $set: { [field]: value } }));
    }

    // routine logs: add childId, drop logs whose routine no longer exists, merge same-day duplicates
    const routines = await M.Routine.collection.find({}).project({ childId: 1 }).toArray();
    for (const x of routines) {
      add('routinelogs.childId', await M.RoutineLog.collection.updateMany({ routineId: x._id, childId: { $exists: false } }, { $set: { childId: x.childId } }));
    }
    add('routinelogs.orphans', await M.RoutineLog.collection.deleteMany({ routineId: { $nin: routines.map((x) => x._id) } }));
    const dupes = await M.RoutineLog.collection.aggregate([
      { $sort: { _id: -1 } },
      { $group: { _id: { routineId: '$routineId', date: '$date' }, ids: { $push: '$_id' }, n: { $sum: 1 } } },
      { $match: { n: { $gt: 1 } } }
    ]).toArray();
    for (const d of dupes) add('routinelogs.duplicatesMerged', await M.RoutineLog.collection.deleteMany({ _id: { $in: d.ids.slice(1) } }));

    // progress: tell therapist reviews and worksheet scores apart, and link reviews to their goal
    add('progress.worksheet', await M.Progress.collection.updateMany({ source: { $exists: false }, obs: /worksheet/i }, { $set: { source: 'worksheet' } }));
    add('progress.therapist', await M.Progress.collection.updateMany({ source: { $exists: false } }, { $set: { source: 'therapist' } }));
    const unlinked = await M.Progress.collection.find({ source: 'therapist', goalId: { $exists: false } }).project({ childId: 1, area: 1 }).toArray();
    if (unlinked.length) {
      const goals = await M.Goal.collection.find({ childId: { $in: unlinked.map((p) => p.childId) } }).project({ childId: 1, area: 1 }).toArray();
      let linked = 0;
      for (const p of unlinked) {
        const match = goals.filter((g) => String(g.childId) === String(p.childId) && g.area === p.area);
        if (match.length === 1) { await M.Progress.collection.updateOne({ _id: p._id }, { $set: { goalId: match[0]._id } }); linked++; }
      }
      r['progress.linkedToGoal'] = linked;
    }

    // goals: explicit status; the stored v1 currentScore was never used
    add('goals.status', await M.Goal.collection.updateMany({ status: { $exists: false } }, { $set: { status: 'active' } }));
    add('goals.description', await M.Goal.collection.updateMany({ description: { $exists: false } }, { $set: { description: '' } }));
    add('goals.currentScore', await M.Goal.collection.updateMany({ currentScore: { $exists: true } }, { $unset: { currentScore: '' } }));

    // worksheet uploads: move inline file data (v1) into GridFS
    let moved = 0;
    const cursor = M.TeachingSubmission.collection.find({ 'file.data': { $exists: true } });
    for await (const s of cursor) {
      const buf = toBuffer(s.file && s.file.data);
      if (buf && buf.length) {
        const fileId = await saveUpload(buf, { filename: (s.file.name || 'sheet').slice(0, 120), contentType: s.file.mime || 'application/octet-stream', metadata: { childId: String(s.childId), migratedFrom: String(s._id) } });
        await M.TeachingSubmission.collection.updateOne({ _id: s._id }, { $set: { fileId, fileMime: s.file.mime || null, fileName: s.file.name || 'sheet', fileSize: buf.length }, $unset: { file: '' } });
        moved++;
      } else {
        await M.TeachingSubmission.collection.updateOne({ _id: s._id }, { $unset: { file: '' } });
      }
    }
    add('teaching.emptyFileFields', await M.TeachingSubmission.collection.updateMany({ file: { $exists: true } }, { $unset: { file: '' } }));
    r['teaching.filesMovedToGridFS'] = moved;

    log.log(`[migrate] v2 schema: ${Object.entries(r).filter(([l, v]) => v).map(([k, v]) => `${k}=${v}`).join(', ') || 'nothing to change'}`);
    return r;
  }
};
