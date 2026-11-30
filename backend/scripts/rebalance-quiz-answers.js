// One-off content fix: in two Learn modules every correct answer was option A.
// Shuffles each question's options with a fixed seed (stable across runs) and updates `answer`.
// Usage: node scripts/rebalance-quiz-answers.js  (only touches files where >60% share a position)
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'content', 'learning');
const hash = (s) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 2166136261);
function shuffle(q) {
  let seed = hash(q.id) || 1;
  const rand = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const order = q.options.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  const correct = q.options[q.answer];
  q.options = order.map((i) => q.options[i]);
  q.answer = q.options.indexOf(correct);
}
for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const full = path.join(dir, file);
  const m = JSON.parse(fs.readFileSync(full, 'utf8'));
  const qs = m.chapters.flatMap((c) => [
    ...(c.subchapters || []).flatMap((s) => s.questions || []),
    ...(c.quiz || [])
  ]);
  if (!qs.length) {
    console.log(`${file}: no questions, skipped`);
    continue;
  }
  const top = Math.max(...Object.values(qs.reduce((a, q) => ({ ...a, [q.answer]: (a[q.answer] || 0) + 1 }), {})));
  if (top / qs.length <= 0.6) { console.log(`${file}: already balanced, skipped`); continue; }
  qs.forEach(shuffle);
  fs.writeFileSync(full, JSON.stringify(m, null, 2) + '\n');
  const dist = qs.reduce((a, q) => ({ ...a, [q.answer]: (a[q.answer] || 0) + 1 }), {});
  console.log(`${file}: rebalanced ${qs.length} questions -> answer positions ${JSON.stringify(dist)}`);
}
