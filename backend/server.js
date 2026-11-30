const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const {
  Child, Episode, Routine, Note, Activity, ActivityFeedback, Progress, Milestone, Goal, Contact
} = require('./models');
const registerAuth = require('./auth');
const { runSeed } = require('./seed');
const { seedPeter } = require('./seedPeter');
const { seedMoreChildren } = require('./seedMoreChildren');
const { seedDemoComplete } = require('./seedDemoComplete');

const app = express();
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

app.use(helmet());
app.use('/api', rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));
app.use('/api/ai', rateLimit({ windowMs: 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false }));
const PORT = process.env.PORT || 5000;
const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY || '';
const OPENROUTER_URL = process.env.OPENROUTER_URL || 'https://openrouter.ai/api/v1/chat/completions';
const OPENROUTER_MODEL = process.env.OPENROUTER_MODEL || 'openrouter/auto';
const ALLOWED_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:3000';

app.use(cors({ origin: ALLOWED_ORIGIN.split(',').map(o => o.trim()) }));
app.use(express.json({ limit: '100kb' }));

// login + token check for every /api route (except /api/health and /api/auth/login)
registerAuth(app);

mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/neuroai')
  .then(async () => {
    console.log('MongoDB connected');
    // Creates only what is missing, never overwrites, so data survives restarts.
    if (process.env.AUTO_SEED !== 'false') {
      try { await runSeed(); } catch (e) { console.error('Seed failed:', e.message); }
      if (process.env.SEED_PETER !== 'false') {
        try { await seedPeter(); } catch (e) { console.error('Peter seed failed:', e.message); }
        try { await seedMoreChildren(); } catch (e) { console.error('More-children seed failed:', e.message); }
        try { await seedDemoComplete(); } catch (e) { console.error('Demo completion seed failed:', e.message); }
      }
    }
  })
  .catch(err => console.error('MongoDB connection error:', err));

// ---------- helpers ----------
const isId = (v) => mongoose.isValidObjectId(v);
const pick = (obj, keys) =>
  Object.fromEntries(keys.filter(k => obj[k] !== undefined).map(k => [k, obj[k]]));

const ageFrom = (dob) => {
  const d = new Date(dob);
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return age;
};

const topCounts = (items) => {
  const map = new Map();
  items.filter(Boolean).forEach(i => map.set(i, (map.get(i) || 0) + 1));
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
};

const validateChild = (req, res, next) => {
  if (!isId(req.params.id)) return res.status(400).json({ error: 'Invalid child id' });
  next();
};

const EPISODE_FIELDS = [
  'childId', 'ts', 'intensity', 'location', 'activity', 'trigger', 'sensoryEnvironment',
  'sleepHours', 'hungerLevel', 'behaviors', 'durationMinutes', 'response',
  'recoveryMinutes', 'calmingInterventions', 'postEpisodeBehavior', 'notes'
];

function ruleBasedSummary(episodes) {
  const triggers = topCounts(episodes.map(e => e.trigger));
  const hours = topCounts(episodes.map(e => new Date(e.ts).getHours()));
  const avg = episodes.reduce((a, e) => a + e.intensity, 0) / episodes.length;
  const parts = [`${episodes.length} recent episodes, average intensity ${avg.toFixed(1)}/5.`];
  if (triggers[0]) parts.push(`Most common trigger: ${triggers[0][0]} (${triggers[0][1]} of ${episodes.length}).`);
  if (hours[0]) parts.push(`Most episodes happen around ${hours[0][0]}:00 (${hours[0][1]} of ${episodes.length}).`);
  return parts.join(' ');
}

async function askOpenRouter(prompt) {
  if (!OPENROUTER_API_KEY) throw new Error('OPENROUTER_API_KEY not set');
  const r = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${OPENROUTER_API_KEY}`
    },
    body: JSON.stringify({
      model: OPENROUTER_MODEL,
      messages: [{ role: 'user', content: prompt }]
    }),
    signal: AbortSignal.timeout(20000)
  });
  if (!r.ok) throw new Error(`OpenRouter ${r.status}`);
  return (await r.json()).choices?.[0]?.message?.content;
}

// ---------- routes ----------
app.get('/api/children', async (req, res) => {
  try {
    // parents see their own children, therapists see the children they were granted
    const filter = req.user.role === 'parent' ? { parentId: req.user.id } : { grants: req.user.id };
    const children = await Child.find(filter).sort({ name: 1 }).lean();
    res.json(children.map(c => ({ _id: c._id, name: c.name, age: ageFrom(c.dob), parentId: c.parentId })));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/children/:id/timeline', validateChild, async (req, res) => {
  try {
    const childId = req.params.id;
    const [episodes, notes, progress, milestones] = await Promise.all([
      Episode.find({ childId }).lean(),
      Note.find({ childId }).lean(),
      Progress.find({ childId }).lean(),
      Milestone.find({ childId }).lean()
    ]);

    const events = [
      ...episodes.map(e => ({
        type: 'episode',
        title: `${e.trigger || 'Episode'} (intensity ${e.intensity}/5)`,
        details: [e.activity, e.location].filter(Boolean).join(' · '),
        ts: e.ts
      })),
      ...notes.map(n => ({ type: 'note', title: `Note from ${n.author}`, details: n.text, ts: n.ts })),
      ...progress.map(p => ({ type: 'progress', title: `${p.area || 'Progress'}: ${p.score ?? ''}`, details: p.obs || '', ts: p.ts })),
      ...milestones.map(m => ({ type: 'milestone', title: m.title, details: '', ts: m.ts }))
    ].sort((a, b) => new Date(b.ts) - new Date(a.ts));

    res.json(events);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/health', (_req, res) =>
  res.json({ ok: true, db: mongoose.connection.readyState === 1 })
);

app.get('/api/children/:id/patterns', validateChild, async (req, res) => {
  try {
    const childId = req.params.id;
    const [episodes, routines] = await Promise.all([
      Episode.find({ childId }).lean(),
      Routine.find({ childId }).lean()
    ]);
    const avgIntensity = episodes.length
      ? Number((episodes.reduce((a, e) => a + e.intensity, 0) / episodes.length).toFixed(1)) : 0;
    const done = routines.filter(r => r.completed).length;
    const toObj = ([name, count]) => ({ name, count });
    res.json({
      avgIntensity,
      totalEpisodes: episodes.length,
      triggerCounts: topCounts(episodes.map(e => e.trigger)).map(toObj),
      locationCounts: topCounts(episodes.map(e => e.location)).map(toObj),
      routineSuccessRate: routines.length ? Math.round((done / routines.length) * 100) : 0
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/children/:id/episodes', validateChild, async (req, res) => {
  try { res.json(await Episode.find({ childId: req.params.id }).sort({ ts: -1 }).limit(50)); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/children/:id/notes', validateChild, async (req, res) => {
  try { res.json(await Note.find({ childId: req.params.id }).sort({ ts: -1 })); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/children/:id/notes', validateChild, async (req, res) => {
  try {
    // author comes from the login, not from the request body
    const text = String(req.body.text || '').trim();
    if (!text) return res.status(400).json({ error: 'text required' });
    res.status(201).json(await Note.create({
      childId: req.params.id,
      author: req.user.name,
      authorRole: req.user.role === 'therapist' ? 'Therapist' : 'Parent',
      text
    }));
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/children/:id/team', validateChild, async (req, res) => {
  try {
    const child = await Child.findById(req.params.id)
      .populate('parentId', 'name email role')
      .populate('grants', 'name email role').lean();
    if (!child) return res.status(404).json({ error: 'Not found' });
    res.json({ parent: child.parentId, therapists: child.grants });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// goals: "current" is derived from the latest Progress entry in the same area,
// so it can never disagree with the progress timeline
app.get('/api/children/:id/goals', validateChild, async (req, res) => {
  try {
    const [goals, progress] = await Promise.all([
      Goal.find({ childId: req.params.id }).lean(),
      Progress.find({ childId: req.params.id }).sort({ ts: 1 }).lean()
    ]);
    res.json(goals.map(g => {
      const inArea = progress.filter(p => p.area === g.area && typeof p.score === 'number');
      const latest = inArea[inArea.length - 1];
      return {
        _id: g._id, area: g.area, title: g.title, targetScore: g.targetScore,
        currentScore: latest ? latest.score : 0,
        history: inArea.slice(-6).map(p => ({ ts: p.ts, score: p.score }))
      };
    }));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/children/:id/contacts', validateChild, async (req, res) => {
  try { res.json(await Contact.find({ childId: req.params.id }).sort({ role: 1 })); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/children/:id/routines', validateChild, async (req, res) => {
  try {
    res.json(await Routine.find({ childId: req.params.id }).sort({ scheduleTime: 1 }));
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/episodes', async (req, res) => {
  try {
    if (!isId(req.body.childId)) return res.status(400).json({ error: 'Valid childId required' });
    const episode = await Episode.create(pick(req.body, EPISODE_FIELDS));
    res.status(201).json(episode);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.patch('/api/routines/:id', async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(400).json({ error: 'Invalid id' });
    if (typeof req.body.completed !== 'boolean') return res.status(400).json({ error: 'completed must be boolean' });
    const routine = await Routine.findByIdAndUpdate(req.params.id, { completed: req.body.completed }, { new: true });
    if (!routine) return res.status(404).json({ error: 'Not found' });
    res.json(routine);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.get('/api/activities', async (_req, res) => {
  try { res.json(await Activity.find()); }
  catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/activities/:id/feedback', async (req, res) => {
  try {
    if (!isId(req.params.id) || !isId(req.body.childId)) return res.status(400).json({ error: 'Invalid id' });
    const fb = await ActivityFeedback.create({
      activityId: req.params.id,
      childId: req.body.childId,
      rating: req.body.rating,
      notes: req.body.notes
    });
    res.status(201).json(fb);
  } catch (e) { res.status(400).json({ error: e.message }); }
});

app.post('/api/ai/analyze', async (req, res) => {
  try {
    const { childId } = req.body;
    if (!isId(childId)) return res.status(400).json({ error: 'Valid childId required' });

    const episodes = await Episode.find({ childId }).sort({ ts: -1 }).limit(20).lean();
    if (!episodes.length) return res.json({ analysis: 'No episodes logged yet.', source: 'none' });

    const slim = episodes.map(({ ts, intensity, trigger, activity, location, durationMinutes }) =>
      ({ ts, intensity, trigger, activity, location, durationMinutes }));

    try {
      const analysis = await askOpenRouter(
        `Analyze these sensory meltdown episodes for a child. Give short, practical pattern insights and calming suggestions. Not medical advice.\n${JSON.stringify(slim)}`
      );
      res.json({ analysis, source: 'openrouter' });
    } catch (err) {
      console.warn('OpenRouter unavailable, using rule-based summary:', err.message);
      res.json({ analysis: ruleBasedSummary(episodes), source: 'rule-based' });
    }
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/ai/chat', async (req, res) => {
  try {
    const { message, childId } = req.body;
    if (!message || !isId(childId)) return res.status(400).json({ error: 'message and valid childId required' });

    const [child, episodes] = await Promise.all([
      Child.findById(childId).lean(),
      Episode.find({ childId }).sort({ ts: -1 }).limit(10).lean()
    ]);
    if (!child) return res.status(404).json({ error: 'Child not found' });

    const context = {
      age: ageFrom(child.dob),
      triggers: child.primaryTriggers,
      calming: child.calmingStrategies,
      recentEpisodes: episodes.map(({ ts, intensity, trigger, location }) => ({ ts, intensity, trigger, location }))
    };

    const reply = await askOpenRouter(
      `You are a supportive assistant for a parent of an autistic child. Be brief and practical, not medical advice.\nContext: ${JSON.stringify(context)}\nParent asks: ${message}`
    );
    res.json({ reply });
  } catch (e) {
    console.warn('Chat failed:', e.message);
    res.status(503).json({ reply: 'The AI assistant is offline right now. Try again later.' });
  }
});

// require('./profile')(app);
// require('./insights')(app);
// require('./therapist')(app);
// require('./care')(app);
// require('./learning')(app);
// require('./teaching')(app);

app.listen(PORT, () => {
  console.log(`Backend on http://localhost:${PORT}`);
  console.log(OPENROUTER_API_KEY ? `OpenRouter: ${OPENROUTER_MODEL}` : 'OpenRouter: not configured (rule-based fallback)');
});

