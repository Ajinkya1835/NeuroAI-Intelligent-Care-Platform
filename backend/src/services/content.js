// Course content lives in JSON files (backend/content/...). They are loaded and validated once
// at start-up; a broken file is skipped with a clear console error instead of crashing the API.
const fs = require('fs');
const path = require('path');
const config = require('../config');

const ROOT = path.join(__dirname, '..', '..', 'content');
const log = (...a) => { if (!config.isTest) console.log(...a); };

function readDir(dir) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full).filter((f) => f.endsWith('.json')).map((file) => {
    try { return { file, data: JSON.parse(fs.readFileSync(path.join(full, file), 'utf8')) }; } catch (e) {
      console.error(`[content] ${dir}/${file}: ${e.message}`);
      return null;
    }
  }).filter(Boolean);
}

// ---------- parent course (Learn) ----------
function validateLearning(m) {
  const errors = [], warnings = [];
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { errors: ['module must be an object'], warnings };
  if (!m.slug || !m.title) errors.push('slug and title are required');
  if (!Array.isArray(m.chapters) || !m.chapters.length) return { errors: [...errors, 'needs at least one chapter'], warnings };
  const seen = new Set();
  const uniq = (id, where) => {
    if (!id) errors.push(`${where}: missing id`);
    else if (seen.has(id)) errors.push(`${where}: duplicate id "${id}"`);
    else seen.add(id);
  };
  const answers = [];
  const checkQuestions = (questions, where) => {
    if (!Array.isArray(questions)) { errors.push(`${where}: questions must be an array`); return; }
    questions.forEach((q, i) => {
      const at = `${where} question ${i + 1}`;
      if (!q || typeof q !== 'object' || Array.isArray(q)) { errors.push(`${at}: question must be an object`); return; }
      uniq(q.id, at);
      if (!q.q || !Array.isArray(q.options) || q.options.length < 2) errors.push(`${at}: question and at least two options are required`);
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= (q.options || []).length) errors.push(`${at}: answer index is invalid`);
      if (!q.explanation) warnings.push(`${at}: explanation is missing`);
      answers.push(q);
    });
  };
  m.chapters.forEach((c, ci) => {
    const at = `chapter ${ci + 1}`;
    if (!c || typeof c !== 'object' || Array.isArray(c)) { errors.push(`${at}: chapter must be an object`); return; }
    uniq(c.id, at);
    if (!c.title) errors.push(`${at}: title is required`);
    if (!Array.isArray(c.subchapters) || !c.subchapters.length) errors.push(`${at}: needs at least one lesson`);
    (Array.isArray(c.subchapters) ? c.subchapters : []).forEach((s, si) => {
      const lessonAt = `${at} lesson ${si + 1}`;
      if (!s || typeof s !== 'object' || Array.isArray(s)) { errors.push(`${lessonAt}: lesson must be an object`); return; }
      uniq(s.id, lessonAt);
      if (!s.title || !s.body) errors.push(`${lessonAt}: title and body are required`);
      checkQuestions(s.questions || [], lessonAt);
    });
    checkQuestions(c.quiz || [], `${at} quiz`);
  });
  if (!answers.length) warnings.push('course has no questions');
  return { errors, warnings };
}

// ---------- home worksheets (Teach) ----------
function worksheetsOf(m) {
  return (m && Array.isArray(m.chapters) ? m.chapters : []).flatMap((c) => c.worksheets || []);
}

function validateTeaching(m) {
  const errors = [], warnings = [];
  if (!m || typeof m !== 'object' || Array.isArray(m)) return { errors: ['module must be an object'], warnings };
  if (!m.slug || !m.title) errors.push('slug and title are required');
  if (!Array.isArray(m.chapters) || !m.chapters.length) return { errors: [...errors, 'needs at least one chapter'], warnings };
  const seen = new Set();
  const uniq = (id, where) => {
    if (!id) errors.push(`${where}: missing id`);
    else if (seen.has(id)) errors.push(`${where}: duplicate id "${id}"`);
    else seen.add(id);
  };
  m.chapters.forEach((c, ci) => {
    const at = `chapter ${ci + 1}`;
    if (!c || typeof c !== 'object' || Array.isArray(c)) { errors.push(`${at}: chapter must be an object`); return; }
    uniq(c.id, at);
    if (!c.title) errors.push(`${at}: title is required`);
    if (!Array.isArray(c.worksheets) || !c.worksheets.length) warnings.push(`${at}: no worksheets`);
    (Array.isArray(c.worksheets) ? c.worksheets : []).forEach((w, wi) => {
      const where = `${at} worksheet ${wi + 1}`;
      if (!w || typeof w !== 'object' || Array.isArray(w)) { errors.push(`${where}: worksheet must be an object`); return; }
      uniq(w.id, where);
      if (!w.title || !w.goal || !Array.isArray(w.items) || !w.items.length) errors.push(`${where}: title, goal and tasks are required`);
      const itemIds = new Set();
      (Array.isArray(w.items) ? w.items : []).forEach((item, ii) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) { errors.push(`${where} task ${ii + 1}: task must be an object`); return; }
        if (!item.id || itemIds.has(item.id)) errors.push(`${where} task ${ii + 1}: missing or duplicate id`);
        itemIds.add(item.id);
        if (!item.prompt) errors.push(`${where} task ${ii + 1}: prompt is required`);
      });
    });
  });
  return { errors, warnings };
}

function loadModules(dir, validate) {
  const modules = [];
  for (const { file, data } of readDir(dir)) {
    const result = validate(data);
    result.warnings.forEach((warning) => log(`[content] ${dir}/${file}: warning: ${warning}`));
    if (result.errors.length) {
      console.error(`[content] ${dir}/${file}: ${result.errors.join('; ')}`);
      continue;
    }
    modules.push(data);
  }
  return modules.sort((a, b) => (a.order || 0) - (b.order || 0));
}

const LEARNING = loadModules('learning', validateLearning);
const TEACHING = loadModules('teaching', validateTeaching);
const LEARNING_BY_SLUG = new Map(LEARNING.map((m) => [m.slug, m]));
const TEACHING_BY_SLUG = new Map(TEACHING.map((m) => [m.slug, m]));
const lessonsOf = (m) => (m && m.chapters ? m.chapters.flatMap((c) => c.subchapters || []) : []);
const findWorksheet = (m, id) => worksheetsOf(m).find((w) => w.id === id) || null;

function publicLearningModule(m) {
  const questions = (items) => (items || []).map(({ answer, ...q }) => q);
  return {
    ...m,
    chapters: m.chapters.map((c) => ({
      ...c,
      subchapters: (c.subchapters || []).map((s) => ({ ...s, questions: questions(s.questions) })),
      quiz: questions(c.quiz)
    }))
  };
}

function publicTeachingModule(m) {
  return JSON.parse(JSON.stringify(m));
}

module.exports = {
  LEARNING, LEARNING_BY_SLUG, lessonsOf, publicLearningModule,
  TEACHING, TEACHING_BY_SLUG, worksheetsOf, findWorksheet, publicTeachingModule,
  validateLearning, validateTeaching
};
