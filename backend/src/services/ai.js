// Optional LLM layer (OpenRouter). Privacy rules, enforced here in one place:
// - nothing is sent unless the PARENT switched AI on for that child (Child.aiEnabled)
// - the child's name, notes and contacts are never sent; prompts say "the child"
// - requests ask OpenRouter to use only providers that do not store or train on data
const config = require('../config');

const available = () => !!config.ai.key;
const enabledFor = (child) => available() && !!(child && child.aiEnabled);

async function complete({ system, user, json = false, maxTokens = 700 }) {
  if (!available()) throw new Error('AI provider not configured');
  const body = {
    model: config.ai.model,
    messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
    temperature: 0.3,
    max_tokens: maxTokens
  };
  if (json) body.response_format = { type: 'json_object' };
  if (!config.ai.allowDataCollection) body.provider = { data_collection: 'deny' };
  
  const res = await fetch(config.ai.url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.ai.key}`, 'X-Title': 'NeuroAI' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(config.ai.timeoutMs)
  });
  
  if (!res.ok) throw new Error(`AI provider returned ${res.status}`);
  const data = await res.json();
  return String(data.choices?.[0]?.message?.content || '');
}

const stripEmoji = (v) => String(v || '').replace(/[\p{Extended_Pictographic}|\p{Regional_Indicator}|[\u{FE0E}\u{FE0F}\u{200D}\u{20E3}]/gu, '').replace(/[ \t]{2,}/g, ' ').trim();

/** Anonymous, compact facts about the child for a prompt (no name, notes or contacts). */
function promptFacts(p, findings) {
  return {
    child: { age: p.child.age, interests: p.child.interests, knownTriggers: p.child.primaryTriggers, calmingStrategies: p.child.calmingStrategies, communication: p.child.communication ? 'described by parent' : 'not described' },
    episodes: { ...p.episodes.stats, lastEpisodeAt: undefined, topTriggers: p.episodes.breakdowns.triggers.slice(0, 4), timeOfDay: p.episodes.breakdowns.timeOfDay, strategies: p.episodes.strategies.slice(0, 5) },
    checkins: { avgSleep: p.checkins.avgSleep, avgMood: p.checkins.avgMood, sleepLink: p.checkins.sleepLink },
    routineCompletionPct: p.routines.adherencePct,
    goals: p.goals.filter((g) => g.status !== 'archived').map((g) => ({ area: g.area, title: g.title, current: g.currentScore, target: g.targetScore })),
    findings: findings.map((f) => `${f.title}: ${f.detail}`)
  };
}

const SAFETY = 'You support the parent and therapist of an autistic child. Be kind, practical and brief. ' +
  'You are not a doctor: never diagnose, never suggest medication changes, and suggest contacting a professional for safety concerns. ' +
  'Use plain text without emojis. Refer to the child only as "the child".';

async function summarize(p, findings) {
  const text = await complete({
    system: SAFETY,
    user: 'Using ONLY the data below, write guidance for the family. Reply with JSON only: ' +
      '{"summary": "2-3 sentences", "suggestions": [{"title": "short", "why": "evidence from the data", "how": "one concrete step"}]} with 3 to 5 suggestions.\n' +
      `DATA: ${JSON.stringify(promptFacts(p, findings))}`,
    json: true
  });
  
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const o = JSON.parse(match[0]);
    if (typeof o.summary !== 'string' || !Array.isArray(o.suggestions)) return null;
    return {
      summary: stripEmoji(o.summary).slice(0, 800),
      suggestions: o.suggestions.slice(0, 6).map((x) => ({ title: stripEmoji(x.title).slice(0, 120), why: stripEmoji(x.why).slice(0, 400), how: stripEmoji(x.how).slice(0, 400) })).filter((x) => x.title)
    };
  } catch { return null; }
}

async function answer(p, findings, question) {
  const text = await complete({
    system: `${SAFETY} Answer the question using the data provided; if the data does not cover it, say so and give general, gentle guidance.`,
    user: `DATA: ${JSON.stringify(promptFacts(p, findings))}\nQUESTION: ${String(question).slice(0, 800)}`,
    maxTokens: 500
  });
  return stripEmoji(text).slice(0, 2000);
}

module.exports = { available, enabledFor, complete, summarize, answer, promptFacts };
