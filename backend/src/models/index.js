const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const userSchema = new Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['parent', 'therapist'], required: true },
  timezone: { type: String, default: 'UTC' },
  tokenVersion: { type: Number, default: 0 },
  lastLoginAt: Date,
  resetTokenHash: { type: String, select: false },
  resetTokenExpires: { type: Date, select: false }
}, { timestamps: true });

const childSchema = new Schema({
  parentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true },
  dob: Date,
  gender: String,
  pronouns: { type: String, default: '' },
  communication: { type: String, default: '' },
  notes: { type: String, default: '' },
  timezone: { type: String, default: 'UTC' },
  aiEnabled: { type: Boolean, default: false },
  interests: { type: [String], default: [] },
  dislikes: { type: [String], default: [] },
  primaryTriggers: { type: [String], default: [] },
  calmingStrategies: { type: [String], default: [] },
  calmPlan: {
    warningSigns: { type: [String], default: [] },
    helps: { type: [String], default: [] },
    avoid: { type: [String], default: [] },
    steps: { type: [String], default: [] },
    safePlace: { type: String, default: '' },
    notes: { type: String, default: '' }
  },
  grants: { type: [Schema.Types.ObjectId], ref: 'User', default: [] }
}, { timestamps: true });
childSchema.index({ parentId: 1 });

const episodeSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  date: Date,
  severity: { type: String, enum: ['low', 'medium', 'high'] },
  ts: { type: Date, default: Date.now },
  intensity: { type: Number, min: 1, max: 5 },
  trigger: String,
  location: String,
  activity: String,
  sensoryEnvironment: String,
  behaviors: { type: [String], default: [] },
  recoveryMinutes: { type: Number, min: 0, max: 1440 },
  calmingInterventions: { type: [String], default: [] },
  postEpisodeBehavior: String,
  response: String,
  sleepHours: { type: Number, min: 0, max: 24 },
  hungerLevel: String,
  loggedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  loggedByName: String,
  triggers: { type: [String], default: [] },
  symptoms: { type: [String], default: [] },
  interventions: { type: [String], default: [] },
  durationMinutes: { type: Number, min: 0, max: 1440 },
  resolution: String,
  notes: { type: String, default: '' }
}, { timestamps: true });
episodeSchema.index({ childId: 1, date: -1 });
episodeSchema.index({ childId: 1, ts: -1 });

const checkinSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  date: { type: String, required: true }, // YYYY-MM-DD
  sleepHours: { type: Number, min: 0, max: 16 },
  sleepQuality: { type: Number, min: 1, max: 5 },
  mood: { type: Number, min: 1, max: 5 },
  anxiety: { type: Number, min: 1, max: 5 },
  appetite: Schema.Types.Mixed,
  focus: { type: Number, min: 1, max: 5 },
  medsTaken: Boolean,
  loggedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  notes: { type: String, default: '' }
}, { timestamps: true });
checkinSchema.index({ childId: 1, date: 1 }, { unique: true });

const routineSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  title: { type: String, required: true },
  description: { type: String, default: '' },
  steps: { type: [String], default: [] },
  days: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] },
  scheduleTime: { type: String, default: '' },
  category: { type: String, default: '' },
  active: { type: Boolean, default: true },
  supports: { type: String, default: '' }
}, { timestamps: true });
routineSchema.index({ childId: 1 });

const routinelogSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  routineId: { type: Schema.Types.ObjectId, ref: 'Routine', required: true },
  date: { type: String, required: true }, // YYYY-MM-DD
  completed: { type: Boolean, default: true },
  status: { type: String, enum: ['completed', 'skipped', 'pending'] },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  notes: { type: String, default: '' }
}, { timestamps: true });
routinelogSchema.index({ childId: 1, date: 1 });
routinelogSchema.index({ routineId: 1, date: 1 }, { unique: true });

// ---------- team ----------
const noteSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  authorId: { type: Schema.Types.ObjectId, ref: 'User' },
  author: { type: String, required: true },
  authorRole: String,
  visibility: { type: String, enum: ['team', 'private'], default: 'team' },
  ts: { type: Date, default: Date.now },
  text: { type: String, required: true, maxlength: 4000 }
});
noteSchema.index({ childId: 1, ts: -1 });

const contactSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  name: { type: String, required: true },
  role: String,
  phone: String,
  email: String,
  notes: { type: String, default: '' }
});
contactSchema.index({ childId: 1 });

// ---------- goals & progress ----------
const goalSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  area: String,
  title: String,
  description: { type: String, default: '' },
  targetScore: Number,
  status: { type: String, enum: ['active', 'archived'], default: 'active' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
goalSchema.index({ childId: 1 });

// source 'therapist' = clinical review of a goal (goalId set); 'worksheet' = home practice score
const progressSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  goalId: { type: Schema.Types.ObjectId, ref: 'Goal' },
  ts: { type: Date, default: Date.now },
  area: String,
  score: Number,
  obs: String,
  source: { type: String, enum: ['therapist', 'worksheet'], default: 'therapist' },
  authorId: { type: Schema.Types.ObjectId, ref: 'User' }
});
progressSchema.index({ childId: 1, ts: -1 });

const milestoneSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  title: String,
  ts: { type: Date, default: Date.now },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' }
});
milestoneSchema.index({ childId: 1, ts: -1 });

// ---------- therapy ----------
const sessionSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  therapistId: { type: Schema.Types.ObjectId, ref: 'User' },
  therapistName: String,
  date: { type: Date, required: true },
  durationMinutes: { type: Number, min: 0, max: 600 },
  type: { type: String, enum: ['clinic', 'online', 'home', 'school'], default: 'clinic' },
  goalIds: { type: [Schema.Types.ObjectId], ref: 'Goal' },
  summary: { type: String, default: '', maxlength: 4000 },
  homePractice: { type: String, default: '', maxlength: 2000 },
  privateNotes: { type: String, default: '', maxlength: 4000 }
}, { timestamps: true });
sessionSchema.index({ childId: 1, date: -1 });

const assignmentSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  createdByName: String,
  title: { type: String, required: true, maxlength: 160 },
  details: { type: String, default: '', maxlength: 2000 },
  kind: { type: String, enum: ['custom', 'worksheet', 'activity'], default: 'custom' },
  moduleSlug: String,
  worksheetId: String,
  activityId: { type: Schema.Types.ObjectId, ref: 'Activity' },
  dueDate: String,
  status: { type: String, enum: ['open', 'done'], default: 'open' },
  completedAt: Date,
  completedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  completionNote: { type: String, default: '', maxlength: 1000 }
}, { timestamps: true });
assignmentSchema.index({ childId: 1, status: 1, dueDate: 1 });

// ---------- activities ----------
const activitySchema = new Schema({
  title: { type: String, required: true },
  category: String,
  description: String,
  minAge: Number,
  maxAge: Number,
  tags: { type: [String], default: [] },
  minutes: Number,
  materials: { type: [String], default: [] },
  steps: { type: [String], default: [] }
});

const activityPlanSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  activityId: { type: Schema.Types.ObjectId, ref: 'Activity', required: true },
  kind: { type: String, enum: ['favorite', 'planned'], required: true },
  date: String,
  done: { type: Boolean, default: false }
});
activityPlanSchema.index({ childId: 1, activityId: 1, kind: 1, date: 1 });

const activityFeedbackSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  activityId: { type: Schema.Types.ObjectId, ref: 'Activity', required: true },
  rating: String,
  notes: String,
  ts: { type: Date, default: Date.now },
  loggedBy: { type: Schema.Types.ObjectId, ref: 'User' }
});
activityFeedbackSchema.index({ childId: 1, ts: -1 });

// ---------- learning (parent course) & teaching (home worksheets) ----------
const learningProgressSchema = new Schema({
  parentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  moduleSlug: { type: String, required: true },
  lessons: [{ _id: false, subId: String, correct: Number, total: Number, completedAt: Date }],
  quizzes: [{ _id: false, chapterId: String, best: Number, last: Number, total: Number, attempts: { type: Number, default: 0 }, lastAt: Date }],
  activityDays: { type: [String], default: [] },
  lastActiveAt: Date
});
learningProgressSchema.index({ parentId: 1, moduleSlug: 1 }, { unique: true });

const teachingSubmissionSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  parentId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  moduleSlug: { type: String, required: true },
  worksheetId: { type: String, required: true },
  ts: { type: Date, default: Date.now },
  day: String,
  score: { type: Number, required: true },
  max: { type: Number, required: true },
  percent: { type: Number, required: true },
  area: String,
  engagement: { type: Number, min: 1, max: 5 },
  minutes: { type: Number, min: 0, max: 180 },
  notes: { type: String, maxlength: 1000, default: '' },
  marks: [{ _id: false, itemId: String, level: { type: Number, min: 0, max: 2 } }],
  // uploaded photo / scan lives in GridFS (bucket "uploads"); v1 stored it inline in `file`
  fileId: Schema.Types.ObjectId,
  fileMime: String,
  fileName: String,
  fileSize: Number,
  progressId: { type: Schema.Types.ObjectId, ref: 'Progress' },
  milestoneId: { type: Schema.Types.ObjectId, ref: 'Milestone' }
});
teachingSubmissionSchema.index({ childId: 1, ts: -1 });

// ---------- notifications & AI cache ----------
const notificationSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  childId: { type: Schema.Types.ObjectId, ref: 'Child' },
  type: { type: String, required: true },
  title: { type: String, required: true },
  body: { type: String, default: '' },
  link: { type: String, default: '' },
  read: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});
notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

const aiInsightSchema = new Schema({
  childId: { type: Schema.Types.ObjectId, ref: 'Child', required: true },
  dataVersion: String,
  source: String,
  result: Schema.Types.Mixed,
  createdAt: { type: Date, default: Date.now }
});
aiInsightSchema.index({ childId: 1 }, { unique: true });

const models = {
  User: mongoose.model('User', userSchema),
  Child: mongoose.model('Child', childSchema),
  Episode: mongoose.model('Episode', episodeSchema),
  DailyCheckin: mongoose.model('DailyCheckin', checkinSchema),
  Routine: mongoose.model('Routine', routineSchema),
  RoutineLog: mongoose.model('RoutineLog', routinelogSchema),
  Note: mongoose.model('Note', noteSchema),
  Contact: mongoose.model('Contact', contactSchema),
  Goal: mongoose.model('Goal', goalSchema),
  Progress: mongoose.model('Progress', progressSchema),
  Milestone: mongoose.model('Milestone', milestoneSchema),
  TherapySession: mongoose.model('TherapySession', sessionSchema),
  Assignment: mongoose.model('Assignment', assignmentSchema),
  Activity: mongoose.model('Activity', activitySchema),
  ActivityPlan: mongoose.model('ActivityPlan', activityPlanSchema),
  ActivityFeedback: mongoose.model('ActivityFeedback', activityFeedbackSchema),
  LearningProgress: mongoose.model('LearningProgress', learningProgressSchema),
  TeachingSubmission: mongoose.model('TeachingSubmission', teachingSubmissionSchema),
  Notification: mongoose.model('Notification', notificationSchema),
  AiInsight: mongoose.model('AiInsight', aiInsightSchema)
};

// Collections that hang off a child (used by delete-child, export and the migration clean-up).
models.CHILD_COLLECTIONS = [
  'Episode', 'DailyCheckin', 'Routine', 'RoutineLog', 'Note', 'Contact', 'Goal', 'Progress', 'Milestone',
  'TherapySession', 'Assignment', 'ActivityPlan', 'ActivityFeedback', 'TeachingSubmission', 'Notification',
  'AiInsight'
];

module.exports = models;
