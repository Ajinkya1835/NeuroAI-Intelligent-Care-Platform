'use client';
import { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, LoaderCircle } from 'lucide-react';
import { Button, ButtonLink, Card, CardHeader, ErrorBox, PageHeader } from '@/components/ui/core';
import { QuestionCard } from '@/components/learn/question-card';
import { RichText } from '@/components/learn/rich-text';
import { errorMessage, post } from '@/lib/api';
import { todayIn } from '@/lib/format';
import type { LearnChapter, LearnLesson, LearnModule, LearnProgress, LearnSubmitResult } from '@/lib/types';

type Props = { mod: LearnModule; chapter: LearnChapter; progress: LearnProgress; timezone: string; onProgress: (progress: LearnProgress) => void };
type AnswerState = Record<string, number>;

export const learnHref = (slug: string, query: { lesson?: string; quiz?: string } = {}) => {
  const params = new URLSearchParams({ module: slug });
  if (query.lesson) params.set('lesson', query.lesson);
  if (query.quiz) params.set('quiz', query.quiz);
  return `/learn?${params.toString()}`;
};

function Assessment({ mod, chapter, scope, targetId, title, questions, progress, timezone, onProgress }: Props & {
  scope: 'lesson' | 'quiz'; targetId: string; title: string; questions: LearnChapter['quiz'];
}) {
  const [answers, setAnswers] = useState<AnswerState>({});
  const [result, setResult] = useState<LearnSubmitResult | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const complete = questions.every((q) => Number.isInteger(answers[q.id]));
  async function submit() {
    if (!complete || busy) return;
    setBusy(true); setError('');
    try {
      const res = await post<LearnSubmitResult>(`/api/learning/modules/${mod.slug}/submit`, {
        scope, targetId, answers, day: todayIn(timezone)
      });
      setResult(res);
      onProgress(res.progress);
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  return <Card className="flex flex-col gap-4">
    <CardHeader title={title} subtitle={scope === 'quiz' ? 'Answer each question, then check your understanding.' : 'A quick check before you finish the lesson.'} />
    {questions.map((q, i) => <QuestionCard key={q.id} question={q} index={i} value={answers[q.id]} onChange={(v) => setAnswers((x) => ({ ...x, [q.id]: v }))} result={result?.results.find((r) => r.id === q.id)} />)}
    {error ? <ErrorBox error={error} /> : null}
    {result ? <div role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-950"><strong>{result.correct} of {result.total} correct.</strong>{result.mastered ? ' Chapter mastered.' : ' Review the explanations and try again when ready.'}</div> : null}
    <Button onClick={submit} disabled={!complete || busy || !!result} loading={busy} icon={busy ? LoaderCircle : CheckCircle2}>{result ? 'Completed' : 'Check answers'}</Button>
    {result ? <ButtonLink href={learnHref(mod.slug)} variant="secondary" icon={ArrowLeft}>Back to module</ButtonLink> : null}
  </Card>;
}

export function LessonView({ mod, chapter, lesson, progress, timezone, onProgress }: Props & { lesson: LearnLesson }) {
  return <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
    <ButtonLink href={learnHref(mod.slug)} variant="ghost" icon={ArrowLeft}>Back to {mod.title}</ButtonLink>
    <PageHeader eyebrow={chapter.title} title={lesson.title} subtitle={`${lesson.minutes} minute lesson`} />
    <Card><RichText text={lesson.body} />{lesson.takeaway ? <p className="mt-4 rounded-xl bg-brand-50 p-3 text-sm font-medium text-brand-900">{lesson.takeaway}</p> : null}</Card>
    {lesson.questions.length ? <Assessment mod={mod} chapter={chapter} scope="lesson" targetId={lesson.id} title="Quick check" questions={lesson.questions} progress={progress} timezone={timezone} onProgress={onProgress} /> : <p className="text-sm text-muted">No check-in questions for this lesson.</p>}
    {lesson.sources?.length ? <Card><CardHeader title="Further reading" />{lesson.sources.map((s, i) => <a key={i} className="block text-sm text-brand-700 underline" href={s.url} target="_blank" rel="noreferrer">{s.label || s.title || s.url}</a>)}</Card> : null}
  </div>;
}

export function QuizView({ mod, chapter, progress, timezone, onProgress }: Props) {
  return <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
    <ButtonLink href={learnHref(mod.slug)} variant="ghost" icon={ArrowLeft}>Back to {mod.title}</ButtonLink>
    <PageHeader eyebrow="Chapter quiz" title={chapter.title} subtitle="Take your time. You can try again after reviewing the explanations." />
    <Assessment mod={mod} chapter={chapter} scope="quiz" targetId={chapter.id} title="Check what you learned" questions={chapter.quiz} progress={progress} timezone={timezone} onProgress={onProgress} />
  </div>;
}
