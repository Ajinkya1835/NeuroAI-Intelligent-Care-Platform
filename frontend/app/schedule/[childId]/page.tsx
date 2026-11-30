'use client';

// Visual schedule ("child mode"): a full-screen, low-distraction view of today's routines for a
// tablet propped on the table. Big steps, "Now" and "Next", one tap to mark a step done.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useSWRConfig } from 'swr';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, PartyPopper, Volume2 } from 'lucide-react';
import { ErrorBox, Spinner, cx } from '@/components/ui/core';
import { useAuth } from '@/lib/auth';
import { useApi } from '@/lib/hooks';
import { errorMessage, put } from '@/lib/api';
import { todayIn, weekdayOfKey } from '@/lib/format';
import type { ChildDetail, RoutineItem } from '@/lib/types';

type ScheduleRoutine = Pick<RoutineItem, '_id' | 'title' | 'scheduleTime' | 'steps' | 'days' | 'active' | 'todayStatus'>;

export default function SchedulePage() {
  const { childId } = useParams<{ childId: string }>();
  const { user, ready } = useAuth();
  const router = useRouter();
  const { mutate } = useSWRConfig();
  useEffect(() => { if (ready && !user) router.replace('/login'); }, [ready, user, router]);
  const { data: child, error: childError, isLoading: childLoading, mutate: reloadChild } = useApi<ChildDetail>(user ? `/api/children/${childId}` : null);
  const { data: routines, error, isLoading, mutate: reload } = useApi<ScheduleRoutine[]>(user ? `/api/children/${childId}/routines` : null, { refreshInterval: 60_000 });
  const todayKey = child ? todayIn(child.timezone) : '';
  const today = useMemo(() => {
    if (!todayKey) return [];
    const weekday = weekdayOfKey(todayKey);
    return (routines || []).filter((routine) => routine.active && routine.days.includes(weekday));
  }, [routines, todayKey]);
  const firstOpen = today.findIndex((routine) => routine.todayStatus !== 'completed');
  const [index, setIndex] = useState<number | null>(null);
  const [stepDone, setStepDone] = useState<Record<string, number[]>>({});
  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState('');
  const [speechError, setSpeechError] = useState('');
  const current = index ?? (firstOpen === -1 ? 0 : firstOpen);
  const routine = today[current];
  const canEdit = user?.role === 'parent' && child?.access?.isParent;

  async function complete() {
    if (!routine || !canEdit || saving) return;
    setSaving(true);
    setErrorText('');
    try {
      await put(`/api/routines/${routine._id}/log`, { status: 'completed' });
      await reload();
      await mutate((key) => typeof key === 'string' && key.startsWith(`/api/children/${childId}`));
      setIndex(null);
    } catch (e) {
      setErrorText(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  function speak(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      setSpeechError('Read aloud is not supported on this device.');
      return;
    }
    setSpeechError('');
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.85;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      setSpeechError(errorMessage(e));
    }
  }

  const pageError = error || childError;
  if (ready && !user) return null;
  if (pageError) return <div className="mx-auto max-w-3xl p-4"><ErrorBox error={pageError} onRetry={() => { void reload(); void reloadChild(); }} /></div>;
  if (!ready || !child || !routines || childLoading || isLoading) return <div className="flex min-h-dvh items-center justify-center bg-sun-soft"><Spinner label="Opening the schedule" /></div>;

  const allDone = today.length > 0 && today.every((item) => item.todayStatus === 'completed');
  const done = stepDone[routine?._id || ''] || [];
  const next = today.slice(current + 1).find((item) => item.todayStatus !== 'completed');

  return (
    <div className="flex min-h-dvh flex-col bg-gradient-to-b from-sun-soft to-white">
      <header className="flex items-center justify-between px-4 py-3">
        <Link href="/routines" className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-ink-2 hover:bg-white/70"><ArrowLeft className="size-4" />Back</Link>
        <p className="text-sm font-semibold text-ink-2">{child.name.split(' ')[0]}&apos;s day</p>
        <span className="w-16" />
      </header>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-8">
        {!today.length ? (
          <div className="m-auto text-center"><p className="text-3xl font-bold text-ink">No routines today</p><p className="mt-2 text-lg text-ink-2">Enjoy a free day.</p></div>
        ) : allDone ? (
          <div className="m-auto flex flex-col items-center text-center">
            <PartyPopper className="size-20 text-amber-500" aria-hidden />
            <p className="mt-4 text-4xl font-bold text-ink">All done!</p>
            <p className="mt-2 text-xl text-ink-2">Great job today, {child.name.split(' ')[0]}.</p>
          </div>
        ) : routine ? (
          <>
            <ol className="mb-6 flex justify-center gap-2" aria-label="Today's routines">
              {today.map((item, i) => (
                <li key={item._id}>
                  <button type="button" onClick={() => setIndex(i)} aria-label={`${item.title}${item.todayStatus === 'completed' ? ', done' : ''}`} aria-current={i === current ? 'step' : undefined}
                    className={cx('h-3 rounded-full transition-all', i === current ? 'w-10 bg-brand-600' : item.todayStatus === 'completed' ? 'w-3 bg-emerald-500' : 'w-3 bg-brand-200')} />
                </li>
              ))}
            </ol>
            <p className="text-center text-lg font-semibold uppercase tracking-wide text-brand-700">Now{routine.scheduleTime ? ` - ${routine.scheduleTime}` : ''}</p>
            <h1 className="mt-1 flex items-center justify-center gap-3 text-center text-4xl font-bold leading-tight text-ink sm:text-5xl">
              {routine.title}
              <button type="button" onClick={() => speak(`${routine.title}. ${routine.steps.join('. ')}`)} aria-label="Read aloud"
                className="inline-flex size-12 items-center justify-center rounded-2xl bg-white text-brand-700 shadow-card"><Volume2 className="size-6" /></button>
            </h1>
            {speechError ? <p role="status" className="mt-2 text-center text-sm text-rose-700">{speechError}</p> : null}
            {routine.steps.length ? (
              <ol className="mt-8 flex flex-col gap-3">
                {routine.steps.map((step, i) => {
                  const isDone = done.includes(i);
                  return (
                    <li key={i}>
                      <button type="button" onClick={() => setStepDone((currentSteps) => ({ ...currentSteps, [routine._id]: isDone ? done.filter((x) => x !== i) : [...done, i] }))} aria-pressed={isDone}
                        className={cx('flex w-full items-center gap-4 rounded-3xl border-2 bg-white px-5 py-5 text-left text-2xl font-semibold transition-colors', isDone ? 'border-emerald-400 bg-emerald-50 text-ink-2' : 'border-line text-ink hover:border-brand-300')}>
                        <span className={cx('inline-flex size-12 shrink-0 items-center justify-center rounded-full text-xl font-bold', isDone ? 'bg-emerald-500 text-white' : 'bg-brand-50 text-brand-700')}>{isDone ? <Check className="size-7" /> : i + 1}</span>
                        <span className={isDone ? 'line-through decoration-emerald-500/50' : ''}>{step}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            ) : null}
            {errorText ? <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{errorText}</p> : null}
            <div className="mt-8 flex items-center justify-between gap-3">
              <button type="button" disabled={current === 0} onClick={() => setIndex(Math.max(0, current - 1))} aria-label="Previous routine"
                className="inline-flex size-14 items-center justify-center rounded-2xl bg-white text-ink shadow-card disabled:opacity-30"><ChevronLeft className="size-7" /></button>
              {canEdit ? (
                <button type="button" onClick={complete} disabled={routine.todayStatus === 'completed' || saving} className="inline-flex h-16 flex-1 items-center justify-center gap-3 rounded-3xl bg-emerald-500 text-2xl font-bold text-white shadow-pop hover:bg-emerald-600 disabled:bg-emerald-300">
                  <Check className="size-8" />{saving ? 'Saving...' : routine.todayStatus === 'completed' ? 'Done' : 'All done'}
                </button>
              ) : <span className="flex-1 text-center text-sm text-muted">View only</span>}
              <button type="button" disabled={current >= today.length - 1} onClick={() => setIndex(Math.min(today.length - 1, current + 1))}
                aria-label="Next routine" className="inline-flex size-14 items-center justify-center rounded-2xl bg-white text-ink shadow-card disabled:opacity-30"><ChevronRight className="size-7" /></button>
            </div>
            {next ? <p className="mt-6 text-center text-xl text-ink-2">Next: <span className="font-semibold text-ink">{next.title}</span>{next.scheduleTime ? ` at ${next.scheduleTime}` : ''}</p> : null}
          </>
        ) : null}
      </main>
    </div>
  );
}
