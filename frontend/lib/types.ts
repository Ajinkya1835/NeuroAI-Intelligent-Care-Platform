// Shapes returned by the NeuroAI API (see docs/API.md).
export type Role = 'parent' | 'therapist';
export type Id = string;

export interface User { id: Id; name: string; email: string; role: Role; timezone: string; createdAt?: string | null }
export interface Person { _id: Id; name: string; email: string }

export interface CalmPlan {
  warningSigns: string[]; helps: string[]; avoid: string[]; steps: string[];
  safePlace: string; notes: string; updatedAt?: string; updatedBy?: string;
}

export interface ChildSummary {
  _id: Id; name: string; dob: string; age: number | null; timezone: string; pronouns: string;
  aiEnabled: boolean; hasCalmPlan: boolean; isOwner: boolean; parentName?: string;
}

export interface ChildDetail extends ChildSummary {
  communication: string; interests: string[]; dislikes: string[]; notes: string;
  primaryTriggers: string[]; calmingStrategies: string[]; calmPlan: Partial<CalmPlan>;
  aiAvailable: boolean;
  team: { parent: Person | null; therapists: Person[] };
  access: { isParent: boolean; isTherapist: boolean };
}

export interface Episode {
  _id: Id; childId: Id; ts: string; intensity: number; trigger?: string; location?: string; activity?: string;
  sensoryEnvironment?: string; sleepHours?: number | null; hungerLevel?: string; behaviors?: string[];
  durationMinutes?: number | null; response?: string; recoveryMinutes?: number | null; calmingInterventions?: string[];
  postEpisodeBehavior?: string; notes?: string; loggedBy?: Id; loggedByName?: string;
}

export interface EpisodeList {
  items: Episode[]; triggers: string[];
  summary: { count: number; avgIntensity: number | null; avgDuration: number | null; avgRecovery: number | null };
}

export type LogStatus = 'completed' | 'skipped' | 'pending' | 'none';
export interface RoutineItem {
  _id: Id; title: string; category: string; scheduleTime: string; steps: string[]; supports: string; days: number[];
  active: boolean; todayStatus: LogStatus; scheduledToday: boolean; week: { date: string; scheduled: boolean; status: LogStatus }[];
  streak: number; doneThisWeek: number; adherencePct: number | null; skipped14: number;
}
export interface RoutineWeek {
  date: string; items: RoutineItem[]; today: { total: number; done: number }; adherencePct: number | null; bestStreak: number;
  needsAttention: { _id: Id; title: string; skipped: number }[]; mostSkipped: string | null;
}

export interface Checkin {
  _id: Id; childId: Id; date: string; sleepHours?: number | null; sleepQuality?: number | null; mood?: number | null;
  appetite?: 'low' | 'normal' | 'high' | ''; medsTaken?: boolean | null; notes?: string;
}
export interface CheckinList {
  today: string; items: Checkin[]; todayCheckin: Checkin | null;
  summary: { count: number; avgSleep: number | null; avgMood: number | null; streak: number };
  series: { date: string; sleepHours: number | null; mood: number | null; episodes: number }[];
}

export interface Note { _id: Id; childId: Id; authorId?: Id; author: string; authorRole?: string; visibility: 'team' | 'private'; ts: string; text: string }
export interface Contact { _id: Id; childId: Id; name: string; role?: string; phone?: string; email?: string; notes?: string }

export interface Goal {
  _id: Id; area: string; title: string; description: string; targetScore: number; status: 'active' | 'achieved' | 'archived';
  currentScore: number | null; percentOfTarget: number | null; lastReviewAt: string | null; reviews: number;
  history: { ts: string; score: number; obs: string }[];
  practice: { sessions: number; avgPercent: number | null; lastAt: string | null };
}

export interface Milestone { _id: Id; childId: Id; title: string; ts: string; createdBy?: Id }

export interface TherapySession {
  _id: Id; childId: Id; therapistId: Id; therapistName: string; date: string; durationMinutes?: number | null;
  type: 'clinic' | 'online' | 'home' | 'school'; goalIds: Id[]; summary: string; homePractice: string; privateNotes?: string;
}

export interface Assignment {
  _id: Id; childId: Id; createdBy: Id; createdByName: string; title: string; details: string;
  kind: 'custom' | 'worksheet' | 'activity'; moduleSlug?: string; worksheetId?: string; activityId?: Id;
  dueDate?: string; status: 'open' | 'done'; completedAt?: string; completionNote?: string; createdAt: string;
}

export interface Finding { id: string; kind: 'watch' | 'positive' | 'info'; title: string; detail: string; suggestion: string | null; area: string }

export interface Overview {
  child: ChildSummary & { interests: string[] };
  today: {
    date: string;
    routines: { total: number; done: number; items: { _id: Id; title: string; scheduleTime: string; status: LogStatus; steps: string[] }[] };
    checkin: Checkin | null;
  };
  episodes: { last7: number; prev7: number; avgIntensity7: number | null; last: { _id: Id; ts: string; intensity: number; trigger: string } | null; daysSinceLast: number | null; trend: string };
  routines: { adherencePct: number | null; bestStreak: number; needsAttention: { _id: Id; title: string; skipped: number }[] };
  homework: { open: number; overdue: number; items: Assignment[] };
  goals: { total: number; achieved: number; closest: Goal | null };
  notes: Note[];
  lastSession: (Omit<TherapySession, 'childId' | 'therapistId'>) | null;
  findings: Finding[];
  checkins: { avgSleep: number | null; avgMood: number | null; count: number };
  timezone: string;
}

export interface Patterns {
  rangeDays: number; from: string; to: string; timezone: string;
  totals: { episodes: number; previous: number; avgIntensity: number | null; previousAvgIntensity: number | null; calmDays: number; longestCalmStreak: number; avgDuration: number | null; avgRecovery: number | null };
  daily: { date: string; count: number; maxIntensity: number }[];
  weekdayByPart: { weekdays: string[]; parts: string[]; grid: number[][] };
  triggers: { name: string; count: number; avgIntensity: number | null; avgDuration: number | null; bestStrategy: { name: string; avgRecovery: number | null; n: number } | null }[];
  strategies: { name: string; used: number; avgRecovery: number | null; avgIntensity: number | null }[];
  behaviors: { name: string; count: number }[];
  locations: { name: string; count: number }[];
  environments: { name: string; count: number }[];
  weekdays: { name: string; count: number }[];
  intensityLevels: { level: number; count: number }[];
  routineLink: { onTrack: { avgEpisodes: number | null; days: number }; slipping: { avgEpisodes: number | null; days: number } };
}

export interface InsightsResponse {
  dataVersion: string; generatedAt: string; rangeDays: number; findings: Finding[];
  stats: { total: number; avgIntensity: number | null; trend: string; daysSinceLast: number | null; avgDuration?: number | null; avgRecovery?: number | null };
  checkins: { count: number; avgSleep: number | null; avgMood: number | null; sleepLink: { thresholdHours: number; shortNights: number; otherNights: number; episodesAfterShort: number; episodesOtherwise: number } | null; series: { date: string; sleepHours: number | null; mood: number | null; episodes: number }[] };
  weekly: { week: string; episodes: number; avgIntensity: number; totalMinutes: number }[];
  ai: { available: boolean; enabled: boolean };
}

export interface AiSummary { summary: string; suggestions: { title: string; why: string; how: string }[]; source: 'ai' | 'rules'; cached: boolean; generatedAt: string; aiAvailable: boolean; aiEnabled: boolean }
export interface AssistantReply { reply: string; source: 'ai' | 'records' | 'help'; intent: string }

export interface Activity {
  _id: Id; title: string; category?: string; description?: string; minAge?: number; maxAge?: number; tags?: string[]; minutes?: number;
  materials?: string[]; steps?: string[]; fit: number; why: string[]; favoriteId: Id | null; plannedId: Id | null; plannedDate: string | null;
  timesCompleted: number; lastRating: string | null; lastNote: string | null; lastAt: string | null;
}
export interface ActivitiesResponse {
  today: string; ratings: string[]; items: Activity[]; categories: string[]; plan: Activity[];
  history: { _id: Id; activityId: Id; title: string; rating: string; notes?: string; ts: string }[]; completedThisWeek: number;
}

export interface Notification { _id: Id; childId?: Id; type: string; title: string; body: string; link: string; read: boolean; createdAt: string }

export interface CaseloadRow {
  _id: Id; name: string; age: number | null; parent: string | null; episodes7d: number; avgIntensity7d: number | null; trend: string;
  adherencePct: number | null; goalsReached: number; goalsTotal: number; openHomework: number; lastReview: string | null; lastSession: string | null;
  flags: { level: 'high' | 'medium' | 'low'; text: string }[]; priority: number;
}

export interface TimelineEvent { type: string; id: Id; ts: string; title: string; details: string; intensity?: number; visibility?: string; private?: boolean }

// ---------- Learn (parent course) ----------
export interface LearnQuestion { id: string; q: string; options: string[] }
export interface LearnLesson { id: string; title: string; minutes: number; body: string; takeaway?: string; questions: LearnQuestion[]; sources?: { label?: string; title?: string; url?: string }[] }
export interface LearnChapter { id: string; title: string; summary?: string; subchapters: LearnLesson[]; quiz: LearnQuestion[] }
export interface LearnModule { slug: string; title: string; level?: string; summary?: string; outcomes?: string[]; keyTakeaways?: string[]; chapters: LearnChapter[] }
export interface LearnProgress {
  percent: number; minutesLeft: number; nextUp: { kind: 'lesson' | 'quiz'; chapterId: string; id: string; title: string } | null;
  lessonsDone: number; lessonsTotal: number; quizzesDone: number; quizzesTotal: number; completedLessons: string[];
  lessonResults: Record<string, { correct: number; total: number }>; quizResults: Record<string, { best: number; last: number; total: number; attempts: number }>;
}
export interface LearnOverview {
  modules: { slug: string; title: string; level?: string; summary?: string; outcomes: string[]; chapters: number; lessons: number; percent: number; minutesLeft: number; nextUp: LearnProgress['nextUp']; status: 'not_started' | 'in_progress' | 'completed'; lastActiveAt: string | null }[];
  continue: ({ moduleSlug: string; moduleTitle: string } & NonNullable<LearnProgress['nextUp']>) | null;
  stats: { percent: number; lessonsDone: number; lessonsTotal: number; quizzesDone: number; quizzesTotal: number; minutesLeft: number; accuracy: number | null; streak: number };
}
export interface LearnSubmitResult { results: { id: string; choice: number; correct: boolean; correctIndex: number; explanation: string }[]; correct: number; total: number; mastered: boolean; progress: LearnProgress }

// ---------- Teach (worksheets) ----------
export interface Worksheet { id: string; title: string; area: string; skill?: string; minutes?: number; goal: string; teach: string; takeaway?: string; materials?: string[]; items: { id: string; type: string; prompt: string }[] }
export interface TeachModule { slug: string; title: string; area?: string; level?: string; ages?: [number, number]; summary?: string; order?: number; chapters: { id: string; title: string; summary?: string; worksheets: Worksheet[] }[] }
export interface WorksheetStats { attempts: number; best: number; last: number; lastAt: string | null; status: 'practising' | 'mastered' }
export interface TeachModuleProgress { worksheetsDone: number; worksheetsTotal: number; mastered: number; percent: number; results: Record<string, WorksheetStats>; nextUp: { worksheetId: string; title: string } | null }
export interface Submission { id: Id; moduleSlug: string; worksheetId: string; ts: string; day?: string; score: number; max: number; percent: number; area?: string; engagement: number | null; minutes: number | null; notes: string; hasFile: boolean; fileMime: string | null; fileName: string | null; marks: { itemId: string; level: number }[]; worksheetTitle?: string }

export interface TeachOverview {
  child: { id: Id; name: string; age: number | null };
  modules: { slug: string; title: string; area?: string; level?: string; ages?: [number, number]; summary?: string; order?: number; ageFit: 'in' | 'below' | 'above'; worksheetsTotal: number; worksheetsDone: number; mastered: number; percent: number; avgPercent: number | null; status: string; nextUp: { worksheetId: string; title: string } | null }[];
  recommendations: { moduleSlug: string; worksheetId: string; title: string; area: string; reason: string }[];
  insights: { tone: 'good' | 'info' | 'watch'; text: string }[];
  stats: { sessions: number; worksheets: number; mastered: number; avgPercent: number | null; independentPct: number | null; promptedPct: number | null; avgEngagement: number | null; minutes: number; lastAt: string | null; worksheetsDone: number; worksheetsTotal: number; streak: number };
  areas: { area: string; sessions: number; avgPercent: number | null; lastPercent: number; independentPct: number | null; trend: 'up' | 'down' | 'steady' | null }[];
  recent: Submission[];
}
export interface TeachSubmitResult { submission: Submission; result: { score: number; max: number; percent: number; independent: number; prompted: number; notYet: number; mastered: boolean; newMilestone: boolean; area: string; skill?: string; message: string }; stats: WorksheetStats }
