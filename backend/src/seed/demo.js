// Demo data: exactly 2 test accounts (1 parent, 1 therapist) with 2 children and sample data
// behind every feature.
//
// SAFE TO RUN AGAIN: every block first checks whether that kind of data already exists for the
// child and only adds what is missing. Existing records and passwords are never changed or
// reset. Recent activity (last 2 weeks) is topped up only if there is none, so dashboards are
// not empty when old demo data is months old.
const bcrypt = require('bcryptjs');
const config = require('../config');
const M = require('../models');
const { findWorksheet, TEACHING_BY_SLUG, LEARNING_BY_SLUG } = require('../services/content');
const { todayKey, addDays, zonedTime, weekdayOfKey, dayKey } = require('../lib/dates');

const PARENT = { name: 'Goon Sharma', email: 'goon@example.com', role: 'parent' };
const THERAPIST = { name: 'Dr. Ajinkya', email: 'dr.ajinkya@neurocare.com', role: 'therapist' };

const LEGACY_DEMO_PARENTS = [
  'may.parker@example.com',
  'neha.mehta@example.com',
  'imran.khan@example.com',
  'divya.nair@example.com'
];
const DEMO_EMAILS = [PARENT.email, THERAPIST.email];

const CHILDREN = [
  {
    name: 'Somik Sharma',
    dob: '2017-04-15',
    pronouns: 'he/him',
    communication: 'Uses short phrases, gestures and picture choices.',
    interests: ['trains', 'music', 'drawing'],
    dislikes: ['loud sudden sounds'],
    primaryTriggers: ['waiting', 'unexpected changes'],
    calmingStrategies: ['quiet space', 'visual countdown', 'drawing'],
    calmPlan: { warningSigns: ['covers ears', 'asks for a break'], helps: ['quiet space', 'visual countdown'], avoid: ['rushing'], steps: ['Offer a choice', 'Give time to respond'], safePlace: 'Quiet corner', notes: '' },
    sleepBase: 8,
    routines: [
      { title: 'Morning steps', description: 'A predictable start to the day.', steps: ['Get dressed', 'Eat breakfast', 'Pack the bag'], days: [1, 2, 3, 4, 5], supports: 'Use the picture checklist.' },
      { title: 'Evening wind-down', description: 'Prepare for bedtime at a calm pace.', steps: ['Choose a book', 'Brush teeth', 'Set out clothes'], days: [0, 1, 2, 3, 4, 5, 6], supports: 'Offer two choices.' }
    ],
    episodes: [
      [12, 3, ['Waiting'], ['visual countdown', 'quiet space'], 18, 'Settled after a quiet break.', 'A short wait before a preferred activity.'],
      [6, 2, ['Unexpected change'], ['advance notice'], 10, 'Returned to the activity.', 'The schedule changed at school.'],
      [2, 4, ['Loud sound'], ['quiet space'], 24, 'Settled with support.', 'A sudden loud sound in a busy room.']
    ],
    notes: [['parent', 4, 'The picture checklist helped with the morning routine.'], ['therapist', 2, 'Continue offering a visual countdown before transitions.']],
    privateNotes: [[2, 'Private example note for therapist access only.']],
    goals: [
      { area: 'communication', title: 'Request a break', targetScore: 80, reviews: [[35, 40, 'Used a gesture with support.'], [14, 60, 'Used a picture choice several times.'], [3, 70, 'Requested a break with less prompting.']] },
      { area: 'daily living', title: 'Follow the morning checklist', targetScore: 80, reviews: [[30, 45, 'Completed steps with reminders.'], [10, 65, 'Completed more steps independently.']] }
    ],
    milestones: [[18, 'Started using a picture choice for breaks.']],
    worksheets: [],
    sessions: [[14, 45, 'clinic', 'Practised requesting a break using picture choices.', 'Use the picture choice during one daily activity.', '']],
    homework: [['Practise asking for a break', 'custom', null, 2, false, 'Try the picture choice once a day.']],
    plan: [['favorite', 'Draw and describe'], ['planned', 'Sort by color', 2]],
    feedback: [['Draw and describe', 'great', 'Chose colors independently.', 5]]
  },
  {
    name: 'Riya Sharma',
    dob: '2019-09-08',
    pronouns: 'she/her',
    communication: 'Communicates with gestures, sounds and picture choices.',
    interests: ['blocks', 'animals', 'songs'],
    dislikes: ['busy crowded spaces'],
    primaryTriggers: ['transitions', 'too many instructions'],
    calmingStrategies: ['favorite song', 'quiet space', 'offering a choice'],
    calmPlan: { warningSigns: ['moves away', 'covers ears'], helps: ['favorite song', 'quiet space'], avoid: ['repeating instructions quickly'], steps: ['Pause', 'Offer one simple choice'], safePlace: 'Reading nook', notes: '' },
    sleepBase: 9,
    routines: [
      { title: 'Getting ready', description: 'A short visual routine before leaving home.', steps: ['Choose clothes', 'Put on shoes', 'Take the bag'], days: [1, 2, 3, 4, 5], supports: 'Show one picture at a time.' },
      { title: 'After-school reset', description: 'A calm transition after school.', steps: ['Put away the bag', 'Choose a quiet activity'], days: [1, 2, 3, 4, 5], supports: 'Allow a quiet break.' }
    ],
    episodes: [
      [11, 2, ['Transition'], ['favorite song'], 8, 'Joined the next activity.', 'Needed extra time to change activities.'],
      [5, 3, ['Busy space'], ['quiet space'], 16, 'Settled after moving to a quieter place.', 'The room was crowded.'],
      [1, 2, ['Too many instructions'], ['offering a choice'], 9, 'Chose one activity and continued.', 'A short pause helped.']
    ],
    notes: [['parent', 3, 'A quiet reset after school made the evening easier.'], ['therapist', 1, 'Continue using one instruction at a time and allow processing time.']],
    privateNotes: [],
    goals: [
      { area: 'communication', title: 'Choose between two activities', targetScore: 80, reviews: [[28, 35, 'Reached toward a preferred option.'], [12, 55, 'Made a choice with picture support.'], [4, 70, 'Chose between two familiar activities.']] },
      { area: 'transitions', title: 'Move between familiar activities', targetScore: 80, reviews: [[25, 40, 'Needed advance warning.'], [8, 60, 'Moved with a visual cue.']] }
    ],
    milestones: [[12, 'Chose a preferred activity using pictures.']],
    worksheets: [],
    sessions: [[12, 40, 'home', 'Practised choosing between two familiar activities.', 'Offer two picture choices during play.', '']],
    homework: [['Choose a play activity', 'custom', null, 3, true, 'Chose blocks from two picture options.']],
    plan: [['favorite', 'Animal matching'], ['planned', 'Build a block pattern', 1]],
    feedback: [['Animal matching', 'great', 'Stayed engaged with a short break.', 4]]
  }
];

const ACTIVITIES = [
  { title: 'Draw and describe', category: 'communication', description: 'Draw a familiar object and invite the child to describe or point to one detail.', minAge: 4, maxAge: 12, tags: ['drawing', 'communication'], minutes: 10, materials: ['paper', 'crayons'], steps: ['Choose a familiar object.', 'Draw it together.', 'Invite a word, gesture or point about one detail.'] },
  { title: 'Sort by color', category: 'learning', description: 'Sort a few familiar objects by one visible feature.', minAge: 3, maxAge: 10, tags: ['sorting', 'visual'], minutes: 8, materials: ['colored blocks'], steps: ['Choose two colors.', 'Show one example.', "Sort together at the child's pace."] },
  { title: 'Animal matching', category: 'learning', description: 'Match familiar animal pictures or toys in a calm, short activity.', minAge: 3, maxAge: 10, tags: ['matching', 'animals'], minutes: 8, materials: ['animal cards or toys'], steps: ['Place two choices in view.', 'Match one pair together.', 'Pause or stop when the child is ready.'] },
  { title: 'Build a block pattern', category: 'play', description: 'Build a simple repeating pattern with blocks.', minAge: 4, maxAge: 12, tags: ['blocks', 'patterns'], minutes: 10, materials: ['building blocks'], steps: ['Make a two-block pattern.', 'Invite the child to continue it.', 'Celebrate any way of taking part.'] },
];

// Idempotent helpers keep existing demo users and records intact.
async function ensureUser(userSpec, log) {
  let user = await M.User.findOne({ email: userSpec.email });
  if (!user) {
    const passwordHash = await bcrypt.hash(process.env.SEED_PASSWORD || 'password123', 10);
    user = await M.User.create({ ...userSpec, passwordHash });
    log(`+ created user ${userSpec.email}`);
  }
  return user;
}

async function ensureChild(spec, parent, therapist, log) {
  let child = await M.Child.findOne({ name: spec.name, parentId: parent._id });
  if (!child) {
    child = await M.Child.create({
      name: spec.name,
      dob: new Date(spec.dob),
      parentId: parent._id,
      grants: [therapist._id],
      timezone: parent.timezone || config.defaultTimezone,
      pronouns: spec.pronouns,
      communication: spec.communication,
      interests: spec.interests,
      dislikes: spec.dislikes,
      primaryTriggers: spec.primaryTriggers,
      calmingStrategies: spec.calmingStrategies,
      calmPlan: spec.calmPlan,
      aiEnabled: false
    });
    log(`+ created child ${spec.name}`);
  } else {
    await M.Child.updateOne(
      { _id: child._id, grants: { $ne: therapist._id } },
      { $addToSet: { grants: therapist._id } }
    );
  }
  return child;
}

async function ensureActivities() {
  const acts = {};
  for (const activity of ACTIVITIES) {
    acts[activity.title] = await M.Activity.findOneAndUpdate(
      { title: activity.title },
      { $setOnInsert: activity },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }
  return acts;
}

function wobble(d, seed) {
  const x = Math.sin(d * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

async function has(Model, query = {}) {
  return Boolean(await Model.exists(query));
}


async function seedChildData(spec, child, parent, therapist, acts, log) {
  const cid = child._id;
  const tz = parent.timezone || config.defaultTimezone;
  const today = todayKey(tz);
  const at = (daysAgo, time = '18:00') => zonedTime(addDays(today, -daysAgo), time, tz);

  if (!(await has(M.Routine, { childId: cid })) && Array.isArray(spec.routines) && spec.routines.length) {
    await M.Routine.insertMany(spec.routines.map((r) => ({ ...r, childId: cid })));
    log(`+ ${spec.routines.length} routines for ${child.name}`);
  }
  const routines = await M.Routine.find({ childId: cid }).lean();
  if (!(await has(M.Episode, { childId: cid, ts: { $gte: at(22, '00:00') } }))) {
    for (const [daysAgo, intensity, triggers, interventions, durationMinutes, response, notes] of spec.episodes || []) {
      const ts = at(daysAgo);
      const trigger = triggers[0] || '';
      const severity = intensity >= 4 ? 'high' : intensity <= 2 ? 'low' : 'medium';
      const doc = {
        childId: cid, ts, date: ts, intensity, severity, trigger, triggers, interventions,
        location: 'home', activity: 'transition', sensoryEnvironment: 'busy room',
        behaviors: ['distress'], calmingInterventions: interventions, durationMinutes,
        recoveryMinutes: durationMinutes, response, resolution: response,
        postEpisodeBehavior: 'returned to activity', sleepHours: spec.sleepBase,
        hungerLevel: 'not recorded', loggedBy: parent._id, loggedByName: parent.name,
        notes, symptoms: ['distress']
      };
      await M.Episode.updateOne({ childId: cid, ts }, { $setOnInsert: doc }, { upsert: true });
    }
  }

  if (routines && routines.length > 0) {
    let logs = 0;
    for (let d = 1; d <= 14; d++) {
      const date = addDays(today, -d);
      for (const [i, r] of routines.entries()) {
        const days = Array.isArray(r.days) && r.days.length ? r.days : [0, 1, 2, 3, 4, 5, 6];
        if (!days.includes(weekdayOfKey(date))) continue;
        const completed = wobble(d, i) < 0.82;
        const status = completed ? 'completed' : 'skipped';
        const res = await M.RoutineLog.updateOne({ routineId: r._id, date }, {
          $setOnInsert: { routineId: r._id, childId: cid, date, completed, status, updatedBy: parent._id }
        }, { upsert: true });
        logs += res.upsertedCount || 0;
      }
    }
    if (logs) log(`+ ${logs} routine log entries for ${child.name}`);
  }

  // daily check-ins for the last 21 days (today left empty so you can try it)
  const eps = await M.Episode.find({ childId: cid, ts: { $gte: zonedTime(addDays(today, -22), '00:00', tz) } }).select('ts').lean();
  const epDays = new Set(eps.map((e) => dayKey(e.ts, tz)));
  let checkins = 0;

  for (let d = 1; d <= 21; d++) {
    const date = addDays(today, -d);
    const hard = epDays.has(date);

    const doc = {
      childId: cid,
      date,
      sleepHours: Math.max(3, Math.round((spec.sleepBase - (hard ? 2 : 0) - wobble(d, 3) * 1.5) * 2) / 2),
      sleepQuality: hard ? 2 : 3 + Math.round(wobble(d, 5) * 2),
      mood: hard ? 2 + Math.round(wobble(d, 7)) : 3 + Math.round(wobble(d, 9) * 2),
      appetite: hard ? 'low' : 'normal',
      medsTaken: null,
      notes: d === 3 ? 'Woke up twice in the night.' : d === 6 ? 'Enjoyed a favorite activity.' : '',
      loggedBy: parent._id
    };
    const res = await M.DailyCheckin.updateOne({ childId: cid, date }, { $setOnInsert: doc }, { upsert: true });
    checkins += res.upsertedCount || 0;
  }
  if (checkins) log(`+ ${checkins} daily check-ins for ${child.name}`);

  if (!(await has(M.Contact, { childId: cid }))) {
    await M.Contact.insertMany([
      { childId: cid, name: therapist.name, role: 'Therapist', email: therapist.email, phone: '+91 98765 43210' },
      // ...(spec.contacts || []).map((c) => ({ ...c, childId: cid })),
      { childId: cid, name: parent.name, role: 'Parent', email: parent.email, phone: '+91 98765 00011' }
    ]);
    log(`+ contacts for ${child.name}`);
  }

  if (!(await has(M.Note, { childId: cid, visibility: { $ne: 'private' } }))) {
    if (spec.notes && spec.notes.length) {
        await M.Note.insertMany(spec.notes.map(([who, d, text]) => {
          const u = who === 'parent' ? parent : therapist;
          return { childId: cid, authorId: u._id, author: u.name, authorRole: who === 'parent' ? 'Parent' : 'Therapist', visibility: 'team', ts: at(d, '19:00'), text };
        }));
        log(`+ team notes for ${child.name}`);
    }
  }
  
  if (!(await has(M.Note, { childId: cid, visibility: 'private' }))) {
    if (spec.privateNotes && spec.privateNotes.length) {
        await M.Note.insertMany(spec.privateNotes.map(([d, text]) => ({ childId: cid, authorId: therapist._id, author: therapist.name, authorRole: 'Therapist', visibility: 'private', ts: at(d, '17:30'), text })));
        log(`+ private therapist notes for ${child.name}`);
    }
  }

  // goals with therapist reviews (reviews only added to goals that have none)
  if (!(await has(M.Goal, { childId: cid }))) {
    if (spec.goals && spec.goals.length) {
        await M.Goal.insertMany(spec.goals.map((g) => ({ childId: cid, area: g.area, title: g.title, targetScore: g.targetScore, status: 'active', createdBy: therapist._id, description: '' })));
        log(`+ ${spec.goals.length} goals for ${child.name}`);
    }
  }

  const goals = await M.Goal.find({ childId: cid }).lean();
  for (const g of goals) {
    if (await M.Progress.exists({ childId: cid, goalId: g._id, source: 'therapist' })) continue;
    const plan = spec.goals ? spec.goals.find((x) => x.title === g.title || x.area === g.area) : null;
    if (!plan || !plan.reviews) continue;
    
    await M.Progress.insertMany(plan.reviews.map(([d, score, obs]) => ({ childId: cid, goalId: g._id, area: g.area, score, obs, source: 'therapist', authorId: therapist._id, ts: at(d, '17:00') })));
    
    const last = plan.reviews[plan.reviews.length - 1];
    if (last[1] >= (g.targetScore || 100) && !(await M.Milestone.exists({ childId: cid, title: `Goal reached: ${g.title}` }))) {
      await M.Milestone.create({ childId: cid, title: `Goal reached: ${g.title}`, ts: at(last[0], '17:05'), createdBy: therapist._id });
    }
  }

  if (!(await has(M.Milestone, { childId: cid }))) {
    if (spec.milestones && spec.milestones.length) {
        await M.Milestone.insertMany(spec.milestones.map(([d, title]) => ({ childId: cid, title, ts: at(d, '12:00') })));
    }
  }

  // worksheet attempts (each creates a linked worksheet Progress row, as in the app)
  if (!(await has(M.TeachingSubmission, { childId: cid }))) {
    const mastered = new Set();
    let made = 0;
    if (spec.worksheets && spec.worksheets.length) {
        for (const [d, slug, wid, levels, engagement, minutes, notes] of spec.worksheets) {
          const mod = TEACHING_BY_SLUG.get(slug);
          const w = findWorksheet(mod, wid);
          if (!w || w.items.length !== levels.length) continue;
          
          const ts = at(d, '17:30');
          const marks = w.items.map((item, i) => ({ itemId: item.id, level: levels[i] }));
          const score = levels.reduce((a, b) => a + b, 0), max = levels.length * 2, percent = Math.round((score / max) * 100);
          
          const progress = await M.Progress.create({ childId: cid, ts, area: w.area, score: percent, obs: `Worksheet "${w.title}": ${score}/${max}`, source: 'worksheet', authorId: parent._id });
          
          let milestoneId;
          if (percent >= 80 && !mastered.has(wid)) { 
              mastered.add(wid); 
              milestoneId = (await M.Milestone.create({ childId: cid, ts, title: `Mastered worksheet: ${w.title}` }))._id; 
          }
          
          await M.TeachingSubmission.create({ childId: cid, parentId: parent._id, moduleSlug: slug, worksheetId: wid, ts, day: addDays(today, -d), score, max, percent, area: w.area, engagement, minutes, notes, marks, progressId: progress._id, milestoneId });
          made++;
        }
    }
    if (made) log(`+ ${made} worksheet attempts for ${child.name}`);
  }

  if (!(await has(M.TherapySession, { childId: cid }))) {
    if (spec.sessions && spec.sessions.length) {
        await M.TherapySession.insertMany(spec.sessions.map(([d, minutes, type, summary, homePractice, privateNotes]) => ({
          childId: cid, therapistId: therapist._id, therapistName: therapist.name, date: at(d, '10:30'), durationMinutes: minutes, type,
          goalIds: goals.slice(0, 2).map((g) => g._id), summary, homePractice, privateNotes
        })));
        log(`+ ${spec.sessions.length} therapy sessions for ${child.name}`);
    }
  }

  if (!(await has(M.Assignment, { childId: cid }))) {
    if (spec.homework && spec.homework.length) {
        for (const [title, kind, ref, due, done, note] of spec.homework) {
          const doc = { childId: cid, createdBy: therapist._id, createdByName: therapist.name, title, kind, details: '', dueDate: addDays(today, due), createdAt: at(Math.max(1, 6 - due), '11:00') };
          if (kind === 'worksheet' && ref) Object.assign(doc, { moduleSlug: ref.moduleSlug, worksheetId: ref.worksheetId });
          if (kind === 'activity' && ref) { 
              if (!acts[ref.activityTitle]) continue; 
              doc.activityId = acts[ref.activityTitle]._id; 
          }
          if (done) Object.assign(doc, { status: 'done', completedAt: at(Math.max(0, -due), '20:00'), completedBy: parent._id, completionNote: note });
          await M.Assignment.create(doc);
        }
        log(`+ home practice for ${child.name}`);
    }
  }

  if (!(await has(M.ActivityPlan, { childId: cid }))) {
    if (spec.plan && spec.plan.length) {
        const docs = spec.plan.filter(([, title]) => acts[title]).map(([kind, title, offset = 0]) => ({ childId: cid, activityId: acts[title]._id, kind, ...(kind === 'planned' ? { date: addDays(today, offset), done: false } : {}) }));
        if (docs.length) await M.ActivityPlan.insertMany(docs);
    }
  }
  
  if (!(await has(M.ActivityFeedback, { childId: cid }))) {
    if (spec.feedback && spec.feedback.length) {
        const docs = spec.feedback.filter(([t]) => acts[t]).map(([t, rating, notes, d]) => ({ activityId: acts[t]._id, childId: cid, rating, notes, ts: at(d, '16:00'), loggedBy: parent._id }));
        if (docs.length) await M.ActivityFeedback.insertMany(docs);
    }
  }
}

async function learning(parent, log) {
  const plan = [['sensory-learning-and-exploration', 1, 1], ['sensory-skills-and-communication', 1, 1]];
  for (const [slug, fullChapters, extralessons] of plan) {
    const mod = LEARNING_BY_SLUG.get(slug);
    if (!mod || (await M.LearningProgress.exists({ parentId: parent._id, moduleSlug: slug }))) continue;
    const tz = parent.timezone || config.defaultTimezone;
    const today = todayKey(tz);
    const lessons = [], quizzes = [], days = new Set();
    const stamp = (d) => { days.add(addDays(today, -d)); return zonedTime(addDays(today, -d), '21:00', tz); };
    
    mod.chapters.forEach((chapter, ci) => {
      const upTo = ci < fullChapters ? chapter.subchapters.length : ci === fullChapters ? extralessons : 0;
      chapter.subchapters.slice(0, upTo).forEach((lesson, li) => {
        const total = (lesson.questions || []).length;
        lessons.push({ subId: lesson.id, total, correct: total > 1 && li === 2 ? total - 1 : total, completedAt: stamp(Math.max(1, 9 - ci * 3 - li)) });
      });
      if (ci < fullChapters) {
        const total = (chapter.quiz || []).length;
        quizzes.push({ chapterId: chapter.id, total, attempts: 1 + (ci % 2), best: Math.max(0, total - 1), last: Math.max(0, total - 1), lastAt: stamp(Math.max(1, 6 - ci)) });
      }
    });
    
    stamp(1);
    await M.LearningProgress.create({ parentId: parent._id, moduleSlug: slug, lessons, quizzes, activityDays: [...days].sort(), lastActiveAt: zonedTime(addDays(today, -1), '21:00', tz) });
    log(`+ parent course progress "${slug}"`);
  }
}

async function notifications(parent, therapist, kids, log) {
  const welcome = { type: 'system', title: 'Welcome to NeuroAI 2.0', body: 'New: daily check-ins, calm plan (SOS), home practice, therapy sessions, PDF reports and private therapist notes.', link: '/dashboard' };
  
  if (!(await M.Notification.exists({ userId: parent._id }))) {
    const [somik, riya] = kids;
    await M.Notification.insertMany([
      { userId: parent._id, ...welcome },
      { userId: parent._id, childId: somik._id, type: 'homework', title: `New home practice for ${somik.name}: Shapes worksheet`, link: '/homework', createdAt: new Date(Date.now() - 3 * 3600e3) },
      { userId: parent._id, childId: somik._id, type: 'session', title: `Session notes for ${somik.name} from ${therapist.name}`, link: '/sessions', createdAt: new Date(Date.now() - 26 * 3600e3), read: true },
      ...(riya ? [{ userId: parent._id, childId: riya._id, type: 'note', title: `${therapist.name} added a note about ${riya.name}`, body: 'Riya used the AAC "break" button twice...', link: '/team', createdAt: new Date(Date.now() - 6 * 3600e3) }] : [])
    ]);
  }
  
  if (!(await M.Notification.exists({ userId: therapist._id }))) {
    await M.Notification.insertMany([
      { userId: therapist._id, ...welcome, link: '/caseload' },
      { userId: therapist._id, childId: kids[0]._id, type: 'homework', title: `${kids[0].name} finished home practice: Count 5 train carriages each evening`, link: '/homework', createdAt: new Date(Date.now() - 2 * 86400e3) },
      ...(kids[1] ? [{ userId: therapist._id, childId: kids[1]._id, type: 'episode', title: `Intensity 4 episode for ${kids[1].name}`, body: 'Trigger: Waiting / Delays', link: '/episodes', createdAt: new Date(Date.now() - 9 * 86400e3), read: true }] : [])
    ]);
  }
  log(`+ notifications checked`);
}

/** Permanently remove the 4 extra v1 demo families (only these exact @example.com parents). */
async function removeLegacyDemoFamilies(log) {
  const { deleteUser } = require('../services/childData');
  const users = await M.User.find({ email: { $in: LEGACY_DEMO_PARENTS }, role: 'parent' }).lean();
  for (const u of users) {
    const kids = await M.Child.find({ parentId: u._id }).select('name').lean();
    await deleteUser(u);
    log(`- removed v1 demo family ${u.email} (${kids.map((k) => k.name).join(', ') || 'no children'})`);
  }
  return users.length;
}

async function ensureDemo({ log = (...a) => console.log('[demo]', ...a) } = {}) {
  const parent = await ensureUser(PARENT, log);
  const therapist = await ensureUser(THERAPIST, log);
  const acts = await ensureActivities();
  const kids = [];
  
  for (const spec of CHILDREN) {
    const child = await ensureChild(spec, parent, therapist, log);
    await seedChildData(spec, child, parent, therapist, acts, log);
    kids.push(child);
  }
  
  await learning(parent, log);
  await notifications(parent, therapist, kids, log);
  return { parent: parent.email, therapist: therapist.email, children: kids.map((k) => k.name) };
}

module.exports = { ensureDemo, removeLegacyDemoFamilies, PARENT, THERAPIST, DEMO_EMAILS, LEGACY_DEMO_PARENTS, ACTIVITIES };
