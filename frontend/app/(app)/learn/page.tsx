'use client';
// Learn: the parent course. Short lessons (about 2 minutes) with a quick check, and a 5-question
// // quiz per chapter. Progress belongs to the signed-in parent, not to a child.
// // URL: /learn (overview) | ?module=slug (chapters) | &lesson=id | &quiz=chapterId
import { Suspense, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useSWRConfig } from 'swr';
import {
  ArrowLeft, ArrowRight, BookOpen, CheckCircle2, Circle, Flame, GraduationCap, ListChecks, Lock, PlayCircle, Target, Timer, Trophy
} from 'lucide-react';
import { Badge, ButtonLink, Card, CardHeader, EmptyState, ErrorBox, Meter, PageHeader, Skeleton, Spinner, Stat, cx } from '@/components/ui/core';
import { LessonView, QuizView, learnHref } from '@/components/learn/player';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/hooks';
import { relative } from '@/lib/format';
import type { LearnModule, LearnOverview, LearnProgress } from '@/lib/types';

type ModuleResponse = { module: LearnModule & { keyTakeaways?: string[] }; progress: LearnProgress };
const STATUS: Record<LearnOverview['modules'][number]['status'], { label: string; tone: 'neutral' | 'brand' | 'good' }> = {
  not_started: { label: 'Not started', tone: 'neutral' }, in_progress: { label: 'In progress', tone: 'brand' }, completed: { label: 'Completed', tone: 'good' }
};

const nextHref = (slug: string, next: LearnProgress['nextUp']) =>
  !next ? learnHref(slug) : next.kind === 'quiz' ? learnHref(slug, { quiz: next.chapterId }) : learnHref(slug, { lesson: next.id });

function OverviewScreen() {
  const { data, error, isLoading, mutate } = useApi<LearnOverview>('/api/learning/overview');
  if (error) return <ErrorBox error={error} onRetry={() => mutate()} />;
  if (isLoading || !data) return <div className="flex flex-col gap-4"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div><Skeleton className="h-32" /><Skeleton className="h-56" /></div>;
  
  const s = data.stats;
  const c = data.continue;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="For parents and carers" title="Learn"
        subtitle="Short, practical lessons about autism, sensory needs and communication. About 2 minutes each, with a quick check at the end." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Course progress" value={`${s.percent}%`} hint={`${s.lessonsDone} of ${s.lessonsTotal} lessons`} icon={GraduationCap} />
        <Stat label="Chapter quizzes" value={`${s.quizzesDone}/${s.quizzesTotal}`} hint={s.minutesLeft ? `about ${s.minutesLeft} min left` : 'all done'} icon={ListChecks} tone="lilac" />
        <Stat label="Answers right" value={s.accuracy === null ? '-' : `${s.accuracy}%`} hint={s.accuracy === null ? 'after your first check' : 'across lessons and quizzes'} icon={Target} tone="peach" />
        <Stat label="Learning streak" value={`${s.streak} ${s.streak === 1 ? 'day' : 'days'}`} hint={s.streak ? 'keep it going today' : 'one lesson starts a streak'} icon={Flame} tone="sun" />
      </div>

      {c ? (
        <Card className="flex flex-col gap-4 border-brand-200 bg-gradient-to-br from-brand-50 to-white sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-600 text-white"><PlayCircle className="size-6" aria-hidden /></span>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Continue where you left off</p>
              <p className="mt-0.5 text-base font-semibold text-ink">{c.title}</p>
              <p className="text-sm text-muted">{c.moduleTitle} - {c.kind === 'quiz' ? 'chapter quiz' : 'lesson'}</p>
            </div>
          </div>
          <ButtonLink href={nextHref(c.moduleSlug, c)} variant="primary" icon={ArrowRight}>Continue</ButtonLink>
        </Card>
      ) : s.lessonsTotal ? (
        <Card className="flex items-center gap-3 border-emerald-200 bg-emerald-50"><Trophy className="size-6 text-emerald-700" aria-hidden /><p className="text-sm font-semibold text-emerald-950">You have finished every lesson and quiz. Wonderful work.</p></Card>
      ) : null}

      <section aria-labelledby="modules-title">
        <h2 id="modules-title" className="mb-3 text-base font-semibold text-ink">Modules</h2>
        {data.modules.length ? (
          <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {data.modules.map((m) => (
              <Card as="li" key={m.slug} className="flex flex-col">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={STATUS[m.status].tone}>{STATUS[m.status].label}</Badge>
                  {m.level ? <Badge tone="lilac">{m.level}</Badge> : null}
                </div>
                <h3 className="mt-3 text-lg font-semibold leading-snug text-ink">{m.title}</h3>
                {m.summary ? <p className="mt-1 text-sm text-ink-2">{m.summary}</p> : null}
                {m.outcomes.length ? (
                  <ul className="mt-3 flex flex-col gap-1 text-sm text-muted">
                    {m.outcomes.slice(0, 3).map((o) => <li key={o} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />{o}</li>)}
                  </ul>
                ) : null}
                <div className="mt-auto pt-4">
                  <div className="flex items-center gap-3"><Meter value={m.percent} label={`${m.title} progress`} /><span className="text-sm font-semibold text-ink tnum">{m.percent}%</span></div>
                  <p className="mt-1.5 text-xs text-muted">{m.chapters} chapters, {m.lessons} lessons{m.minutesLeft ? `, about ${m.minutesLeft} min left` : ''}{m.lastActiveAt ? `. Last opened ${relative(m.lastActiveAt)}` : ''}</p>
                  <ButtonLink href={learnHref(m.slug)} variant={m.status === 'in_progress' ? 'primary' : 'secondary'} className="mt-3 w-full" icon={m.status === 'completed' ? BookOpen : ArrowRight}>
                    {m.status === 'not_started' ? 'Start module' : m.status === 'completed' ? 'Review module' : 'Continue module'}
                  </ButtonLink>
                </div>
              </Card>
            ))}
          </ul>
        ) : <EmptyState icon={GraduationCap} title="No modules available">The course content could not be loaded. Please try again later.</EmptyState>}
      </section>
    </div>
  );
}

function ModuleScreen({ slug, lessonId, quizId }: { slug: string; lessonId: string | null; quizId: string | null }) {
  const key = `/api/learning/modules/${slug}`;
  const { data: raw, error, isLoading, mutate } = useApi<ModuleResponse>(key);
  const { mutate: mutateGlobal } = useSWRConfig();
  const { user } = useAuth();
  const data = raw && raw.module.slug === slug ? raw : undefined;

  const onProgress = useCallback((progress: LearnProgress) => {
    mutate((cur) => (cur ? { ...cur, progress } : cur), { revalidate: false });
    mutateGlobal('/api/learning/overview');
  }, [mutate, mutateGlobal]);

  if (error) {
    return (
      <div className="flex flex-col gap-4">
        <Link href="/learn" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft className="size-4" />All modules</Link>
        <ErrorBox error={error} onRetry={() => mutate()} />
      </div>
    );
  }
  if (isLoading || !data) return <div className="flex flex-col gap-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-32" /><Skeleton className="h-64" /></div>;

  const { module: mod, progress } = data;
  const tz = user?.timezone || 'UTC';

  if (lessonId) {
    const chapter = mod.chapters.find((c) => c.subchapters.some((s) => s.id === lessonId));
    const lesson = chapter?.subchapters.find((s) => s.id === lessonId);
    if (!chapter || !lesson) return <EmptyState icon={ListChecks} title="Lesson not found" action={<ButtonLink href={learnHref(slug)} icon={ArrowLeft}>Back to the module</ButtonLink>}>This lesson may have moved.</EmptyState>;
    return <LessonView key={lesson.id} mod={mod} chapter={chapter} lesson={lesson} progress={progress} timezone={tz} onProgress={onProgress} />;
  }
  
  if (quizId) {
    const chapter = mod.chapters.find((c) => c.id === quizId);
    if (!chapter) return <EmptyState icon={ListChecks} title="Quiz not found" action={<ButtonLink href={learnHref(slug)} icon={ArrowLeft}>Back to the module</ButtonLink>}>This quiz may have moved.</EmptyState>;
    return <QuizView key={chapter.id} mod={mod} chapter={chapter} progress={progress} timezone={tz} onProgress={onProgress} />;
  }

  const done = new Set(progress.completedLessons);
  return (
    <div className="flex flex-col gap-6">
      <Link href="/learn" className="inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft className="size-4" />All modules</Link>
      <PageHeader eyebrow={mod.level ? `${mod.level} module` : 'Module'} title={mod.title} subtitle={mod.summary}
        actions={progress.nextUp ? <ButtonLink href={nextHref(slug, progress.nextUp)} variant="primary" icon={ArrowRight}>{progress.lessonsDone || progress.quizzesDone ? 'Continue' : 'Start the first lesson'}</ButtonLink> : null} />

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          {mod.chapters.map((c, ci) => {
            const lessonsDone = c.subchapters.filter((s) => done.has(s.id)).length;
            const unlocked = lessonsDone === c.subchapters.length;
            const quiz = progress.quizResults[c.id];
            const mastered = quiz && quiz.total > 0 && quiz.best / quiz.total >= 0.8;
            return (
              <Card key={c.id} as="section" aria-labelledby={`chapter-${ci}`}>
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted">Chapter {ci + 1}</p>
                    <h2 id={`chapter-${ci}`} className="text-base font-semibold text-ink">{c.title}</h2>
                    {c.summary ? <p className="mt-0.5 text-sm text-muted">{c.summary}</p> : null}
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-ink-2 tnum">{lessonsDone}/{c.subchapters.length}</span>
                </div>
                <ol className="flex flex-col gap-1">
                  {c.subchapters.map((s, si) => {
                    const isDone = done.has(s.id);
                    const r = progress.lessonResults[s.id];
                    return (
                      <li key={s.id}>
                        <Link href={learnHref(slug, { lesson: s.id })} className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-brand-50">
                          {isDone ? <CheckCircle2 className="size-5 shrink-0 text-emerald-600" aria-label="Done" /> : <Circle className="size-5 shrink-0 text-slate-300" aria-label="Not done yet" />}
                          <span className="flex-1 text-sm text-ink"><span className="text-muted">{si + 1}. </span>{s.title}</span>
                          <span className="hidden text-xs text-muted sm:inline">{isDone && r && r.total ? `${r.correct}/${r.total} right` : `${s.minutes || 2} min`}</span>
                          <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />
                        </Link>
                      </li>
                    );
                  })}
                </ol>
                {(c.quiz || []).length ? (
                  unlocked ? (
                    <Link href={learnHref(slug, { quiz: c.id })} className={cx('mt-3 flex items-center gap-3 rounded-xl border px-3 py-3 transition-colors', mastered ? 'border-emerald-200 bg-emerald-50 hover:bg-emerald-100/70' : 'border-brand-200 bg-brand-50 hover:bg-brand-100/70')}>
                      {mastered ? <Trophy className="size-5 shrink-0 text-emerald-700" aria-hidden /> : <ListChecks className="size-5 shrink-0 text-brand-700" aria-hidden />}
                      <span className="flex-1 text-sm font-semibold text-ink">{quiz ? (mastered ? 'Chapter mastered' : 'Retake the chapter quiz') : 'Take the chapter quiz'}</span>
                      <span className="text-xs text-muted">{quiz ? `best ${quiz.best}/${quiz.total}` : `${c.quiz!.length} questions`}</span>
                    </Link>
                  ) : (
                    <p className="mt-3 flex items-center gap-3 rounded-xl border border-dashed border-line px-3 py-3 text-sm text-muted"><Lock className="size-4 shrink-0" aria-hidden />Chapter quiz unlocks after the {c.subchapters.length - lessonsDone === 1 ? 'last lesson' : `${c.subchapters.length - lessonsDone} remaining lessons`}</p>
                  )
                ) : null}
              </Card>
            );
          })}
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader icon={GraduationCap} title="Your progress" />
            <div className="flex items-center gap-3"><Meter value={progress.percent} label="Module progress" /><span className="text-sm font-semibold text-ink tnum">{progress.percent}%</span></div>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div><dt className="text-muted">Lessons</dt><dd className="font-semibold text-ink tnum">{progress.lessonsDone}/{progress.lessonsTotal}</dd></div>
              <div><dt className="text-muted">Quizzes</dt><dd className="font-semibold text-ink tnum">{progress.quizzesDone}/{progress.quizzesTotal}</dd></div>
              <div className="col-span-2"><dt className="text-muted">Time left</dt><dd className="flex items-center gap-1.5 font-semibold text-ink"><Timer className="size-4 text-muted" aria-hidden />{progress.minutesLeft ? `About ${progress.minutesLeft} minutes` : 'Finished'}</dd></div>
            </dl>
          </Card>
          {(mod.outcomes || []).length ? (
            <Card>
              <CardHeader icon={Target} title="You will learn to" />
              <ul className="flex flex-col gap-2 text-sm text-ink-2">{mod.outcomes!.map((o) => <li key={o} className="flex gap-2"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />{o}</li>)}</ul>
            </Card>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function LearnInner() {
  const { user } = useAuth();
  const params = useSearchParams();
  if (user && user.role !== 'parent') {
    return (
      <EmptyState icon={GraduationCap} title="Learn is the parent course" className="mx-auto mt-6 max-w-xl"
        action={<ButtonLink href="/caseload" variant="primary" icon={ArrowLeft}>Back to caseload</ButtonLink>}>
        These short lessons are written for parents and carers, and each family&apos;s progress stays private to them.
        You can suggest a lesson in a session summary or as home practice.
      </EmptyState>
    );
  }
  const slug = params.get('module');
  if (!slug) return <OverviewScreen />;
  return <ModuleScreen slug={slug} lessonId={params.get('lesson')} quizId={params.get('quiz')} />;
}

export default function LearnPage() {
  return <Suspense fallback={<div className="py-20 text-center"><Spinner /></div>}><LearnInner /></Suspense>;
}
