'use client';
// Lesson and chapter-quiz players for the parent course. Answers are checked on the server
// (the browser never receives the correct answers until after submitting).
import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowRight, CheckCircle2, ExternalLink, Lightbulb, Lock, PartyPopper, RotateCcw, Send, Timer } from 'lucide-react';
import { Badge, Button, ButtonLink, Card, cx } from '@/components/ui/core';
import { useToast } from '@/components/ui/overlay';
import { errorMessage, post } from '@/lib/api';
import { todayIn } from '@/lib/format';
import type { LearnChapter, LearnLesson, LearnModule, LearnProgress, LearnSubmitResult } from '@/lib/types';
import { QuestionCard, type QuestionResult } from './question-card';
import { RichText } from './rich-text';

type Source = { label?: string; title?: string; url?: string };

export function learnHref(slug: string, target?: { lesson?: string; quiz?: string }) {
  if (!slug) return '/learn';
  const q = new URLSearchParams({ module: slug });
  if (target?.lesson) q.set('lesson', target.lesson);
  if (target?.quiz) q.set('quiz', target.quiz);
  return `/learn?${q.toString()}`;
}

/** Where to go after a lesson: next lesson, the chapter quiz, the next chapter, or back to the module. */
function nextAfterLesson(mod: LearnModule, chapter: LearnChapter, lesson: LearnLesson) {
  const lessonIndex = chapter.subchapters.findIndex((l) => l.id === lesson.id);
  const nextLesson = chapter.subchapters[lessonIndex + 1];
  if (nextLesson) return { label: `Next: ${nextLesson.title}`, href: learnHref(mod.slug, { lesson: nextLesson.id }) };
  if (chapter.quiz.length) return { label: 'Take the chapter quiz', href: learnHref(mod.slug, { quiz: chapter.id }) };
  const chapterIndex = mod.chapters.findIndex((c) => c.id === chapter.id);
  const nextChapter = mod.chapters[chapterIndex + 1];
  if (nextChapter) {
    const firstLesson = nextChapter.subchapters[0];
    if (firstLesson) return { label: `Start: ${nextChapter.title}`, href: learnHref(mod.slug, { lesson: firstLesson.id }) };
    if (nextChapter.quiz.length) return { label: `Take ${nextChapter.title} quiz`, href: learnHref(mod.slug, { quiz: nextChapter.id }) };
  }
  return { label: 'Back to the module', href: learnHref(mod.slug) };
}

function useSubmit(slug: string, timezone: string | undefined, onProgress: (p: LearnProgress) => void) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function submit(scope: 'lesson' | 'quiz', targetId: string, answers: Record<string, number>) {
    setBusy(true);
    try {
      const r = await post<LearnSubmitResult>(`/api/learning/modules/${slug}/submit`, { scope, targetId, answers, day: todayIn(timezone) });
      onProgress(r.progress);
      return r;
    } catch (e) {
      toast(errorMessage(e), 'bad');
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, submit };
}

function Questions({ questions, answers, setAnswers, results }: { questions: LearnLesson['questions']; answers: Record<string, number>; setAnswers: (a: Record<string, number>) => void; results: Map<string, QuestionResult> | null }) {
  return (
    <div className="flex flex-col gap-3">
      {questions.map((q, i) => (
        <QuestionCard key={q.id} q={q} number={i + 1} total={questions.length} value={answers[q.id]} result={results?.get(q.id)}
          onPick={(choice) => setAnswers({ ...answers, [q.id]: choice })} />
      ))}
    </div>
  );
}

export function LessonView({ mod, chapter, lesson, progress, timezone, onProgress }: { mod: LearnModule; chapter: LearnChapter; lesson: LearnLesson; progress: LearnProgress; timezone: string; onProgress: (p: LearnProgress) => void }) {
  const lessonIndex = chapter.subchapters.findIndex((l) => l.id === lesson.id);
  const done = progress.completedLessons.includes(lesson.id);
  const { busy, submit } = useSubmit(mod.slug, timezone, onProgress);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<LearnSubmitResult | null>(null);
  const questions = lesson.questions || [];
  const allAnswered = questions.every((q) => answers[q.id] !== undefined);
  const next = nextAfterLesson(mod, chapter, lesson);
  const sources = (lesson.sources || []).filter((s: Source) => !!s.url && /^https?:\/\//.test(s.url));

  async function check() {
    const r = await submit('lesson', lesson.id, answers);
    if (r) setResult(r);
  }

  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
        <Link href={learnHref(mod.slug)} className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"><ArrowLeft className="size-4" aria-hidden />{mod.title}</Link>
        <span aria-hidden>/</span><span>{chapter.title}</span>
      </nav>
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
          <span>Lesson {lessonIndex + 1} of {chapter.subchapters.length}</span>
          {lesson.minutes ? <span className="inline-flex items-center gap-1"><Timer className="size-3.5" aria-hidden />About {lesson.minutes} min</span> : null}
          {done ? <Badge tone="good" icon={CheckCircle2}>Completed</Badge> : null}
        </div>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-ink">{lesson.title}</h1>
        <RichText text={lesson.body} className="mt-5 flex flex-col gap-4 text-[16px] leading-relaxed text-ink-2" />
        {lesson.takeaway ? (
          <div className="mt-6 flex gap-3 rounded-2xl bg-sun-soft p-4 text-amber-950">
            <Lightbulb className="mt-0.5 size-5 shrink-0 text-amber-700" aria-hidden />
            <div><p className="text-sm font-semibold">Key point</p><p className="mt-0.5 text-[15px]">{lesson.takeaway}</p></div>
          </div>
        ) : null}
      </div>
      {sources.length ? (
        <div className="mt-6 border-t border-line-soft pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Sources</p>
          <ul className="mt-2 flex flex-col gap-1">
            {sources.map((s) => (
              <li key={s.url}><a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-brand-700 hover:underline">{s.label || s.title || s.url}<ExternalLink className="size-3.5" aria-hidden /><span className="sr-only">(opens in a new tab)</span></a></li>
            ))}
          </ul>
        </div>
      ) : null}
      <Card>
        <section aria-labelledby="lesson-check" className="flex flex-col gap-3">
          <h2 id="lesson-check" className="text-base font-semibold text-ink">{questions.length ? 'Quick check' : 'Finished reading'}</h2>
          {questions.length ? <Questions questions={questions} answers={answers} setAnswers={setAnswers} results={result ? new Map(result.results.map((r): [string, QuestionResult] => [r.id, r])) : null} /> : null}
          {result ? (
            <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-ink-2">
                {result.total ? <><span className="font-semibold text-ink">{result.correct} of {result.total}</span> right. </> : null}
                Lesson saved to your progress.
              </p>
              <div className="flex flex-wrap gap-2">
                {result.total && result.correct < result.total ? <Button variant="secondary" icon={RotateCcw} onClick={() => { setResult(null); setAnswers({}); }}>Try again</Button> : null}
                <ButtonLink href={next.href} variant="primary" icon={ArrowRight}>{next.label}</ButtonLink>
              </div>
            </Card>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button icon={questions.length ? Send : CheckCircle2} loading={busy} disabled={!allAnswered} onClick={check}>{questions.length ? 'Check my answers' : 'Mark as read'}</Button>
              {questions.length && !allAnswered ? <span className="text-sm text-muted">Answer {questions.length === 1 ? 'the question' : 'both questions'} to continue.</span> : null}
              {done ? <ButtonLink href={next.href} variant="ghost" icon={ArrowRight}>Skip to {next.label.replace(/Next: /, '')}</ButtonLink> : null}
            </div>
          )}
        </section>
      </Card>
    </article>
  );
}

export function QuizView({ mod, chapter, progress, timezone, onProgress }: { mod: LearnModule; chapter: LearnChapter; progress: LearnProgress; timezone: string; onProgress: (p: LearnProgress) => void }) {
  const { busy, submit } = useSubmit(mod.slug, timezone, onProgress);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<LearnSubmitResult | null>(null);
  const questions = chapter.quiz || [];
  const remaining = chapter.subchapters.filter((s) => !progress.completedLessons.includes(s.id));
  const previous = progress.quizResults[chapter.id];
  const allAnswered = questions.every((q) => answers[q.id] !== undefined);
  const resultMap = result ? new Map(result.results.map((r): [string, QuestionResult] => [r.id, r])) : null;
  const chapterIndex = mod.chapters.findIndex((c) => c.id === chapter.id);
  const nextChapter = mod.chapters[chapterIndex + 1];
  const nextAfter = (() => {
    if (!nextChapter) return { label: 'Back to the module', href: learnHref(mod.slug) };
    const firstLesson = nextChapter.subchapters[0];
    if (firstLesson) return { label: `Start: ${nextChapter.title}`, href: learnHref(mod.slug, { lesson: firstLesson.id }) };
    if (nextChapter.quiz.length) return { label: `Take ${nextChapter.title} quiz`, href: learnHref(mod.slug, { quiz: nextChapter.id }) };
    return { label: 'Back to the module', href: learnHref(mod.slug) };
  })();

  async function check() {
    const r = await submit('quiz', chapter.id, answers);
    if (r) setResult(r);
  }

  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
        <Link href={learnHref(mod.slug)} className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"><ArrowLeft className="size-4" aria-hidden />{mod.title}</Link>
        <span aria-hidden>/</span><span>{chapter.title}</span>
      </nav>
      <div>
        <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Chapter quiz</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink">{chapter.title}</h1>
        <p className="mt-1 text-sm text-muted">{questions.length} questions. Get {Math.ceil(questions.length * 0.8)} or more right to master the chapter.{previous ? ` Best so far: ${previous.best}/${previous.total} (${previous.attempts} ${previous.attempts === 1 ? 'try' : 'tries'}).` : ''}</p>
      </div>
      {remaining.length ? (
        <Card className="flex flex-col gap-3 border-amber-200 bg-amber-50/60">
          <p className="flex items-center gap-2 font-semibold text-amber-950"><Lock className="size-4" aria-hidden />Finish the lessons in this chapter to unlock the quiz</p>
          <ul className="flex flex-col gap-1.5">
            {remaining.map((l) => <li key={l.id}><Link href={learnHref(mod.slug, { lesson: l.id })} className="inline-flex items-center gap-2 font-semibold text-brand-700 hover:underline"><ArrowRight className="size-4" aria-hidden />{l.title}</Link></li>)}
          </ul>
        </Card>
      ) : (
        <>
          {result ? (
            <Card className={cx('flex flex-col gap-3', result.mastered ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50')}>
              <div role="status" className="flex items-center gap-3">
                {result.mastered ? <PartyPopper className="mt-0.5 size-6 shrink-0 text-emerald-700" aria-hidden /> : <RotateCcw className="mt-0.5 size-6 shrink-0 text-amber-700" aria-hidden />}
                <div>
                  <p className={cx('text-lg font-bold', result.mastered ? 'text-emerald-950' : 'text-amber-950')}>{result.mastered ? 'Chapter mastered!' : 'Good effort. Almost there.'}</p>
                  <p className={cx('mt-0.5 text-sm', result.mastered ? 'text-emerald-900' : 'text-amber-900')}>{result.mastered ? 'Lovely work. What you learn here makes everyday moments easier for your child.' : 'Read the explanations below, then try again whenever you are ready.'}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" icon={RotateCcw} onClick={() => { setResult(null); setAnswers({}); }}>Retake quiz</Button>
                <ButtonLink href={nextAfter.href} variant="primary" icon={ArrowRight}>{nextAfter.label}</ButtonLink>
              </div>
            </Card>
          ) : null}
          <Questions questions={questions} answers={answers} setAnswers={setAnswers} results={resultMap} />
          {!result ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button icon={Send} loading={busy} disabled={!allAnswered} onClick={check}>Check my answers</Button>
              {!allAnswered ? <span className="text-sm text-muted">Answer all {questions.length} questions</span> : null}
            </div>
          ) : null}
        </>
      )}
    </article>
  );
}
