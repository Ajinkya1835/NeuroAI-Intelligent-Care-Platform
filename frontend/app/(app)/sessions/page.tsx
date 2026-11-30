'use client';
import { useMemo, useState } from 'react';
import { useSWRConfig } from 'swr';
import { CalendarDays, Clock3, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { Button, Card, CardHeader, EmptyState, ErrorBox, IconButton, PageHeader, Skeleton, Stat, cx } from '@/components/ui/core';
import { RequireChild } from '@/components/shell/app-shell';
import { SessionForm } from '@/components/sessions/session-form';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { fmtDate, relative } from '@/lib/format';
import { del, errorMessage } from '@/lib/api';
import type { Goal, TherapySession } from '@/lib/types';
import { useConfirm, useToast } from '@/components/ui/overlay';

function SessionCard({ session, tz, own, goals, onEdit, onDelete }: {
  session: TherapySession; tz: string; own: boolean; goals: Map<string, Goal>; onEdit: () => void; onDelete: () => void;
}) {
  const linkedGoals = (session.goalIds || []).map((id) => goals.get(id)).filter((g): g is Goal => !!g);
  return (
    <Card as="li" className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="text-sm font-semibold text-ink">{fmtDate(session.date, tz)}</h3>
            <span className="text-xs text-muted">{session.durationMinutes ? `${session.durationMinutes} min` : 'Duration not recorded'}</span>
            <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium capitalize text-brand-700">{session.type}</span>
          </div>
          <p className="mt-1 text-xs text-muted">With {session.therapistName}{session.date ? ` · ${relative(session.date)}` : ''}</p>
        </div>
        {own ? (
          <div className="flex shrink-0 items-center gap-1">
            <IconButton icon={Pencil} label="Edit session" onClick={onEdit} />
            <IconButton icon={Trash2} label="Delete session" onClick={onDelete} />
          </div>
        ) : null}
      </div>
      {session.summary ? <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-ink-2">{session.summary}</p> : null}
      {session.homePractice ? (
        <div className="mt-3 rounded-xl bg-sun-50 p-3">
          <p className="text-xs font-semibold text-ink">Home practice</p>
          <p className="mt-1 whitespace-pre-wrap text-sm text-ink-2">{session.homePractice}</p>
        </div>
      ) : null}
      {linkedGoals.length ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {linkedGoals.map((goal) => <span key={goal._id} className="inline-flex items-center gap-1 rounded-full bg-lilac-50 px-2.5 py-1 text-xs text-lilac-700"><Target className="size-3" />{goal.title}</span>)}
        </div>
      ) : null}
      {own && session.privateNotes ? (
        <details className="mt-3 rounded-xl border border-line bg-canvas p-3">
          <summary className="cursor-pointer text-xs font-medium text-muted">Private therapist note</summary>
          <p className="mt-2 whitespace-pre-wrap text-sm text-ink-2">{session.privateNotes}</p>
        </details>
      ) : null}
    </Card>
  );
}

function SessionsInner() {
  const { child, childId } = useChild();
  const { user } = useAuth();
  const { data: sessions, error, isLoading, mutate } = useChildApi<TherapySession[]>('/sessions');
  const { data: goals } = useChildApi<Goal[]>('/goals');
  const { mutate: mutateAll } = useSWRConfig();
  const [formSession, setFormSession] = useState<TherapySession | null | undefined>(undefined);
  const confirm = useConfirm();
  const toast = useToast();
  const timezone = child?.timezone || user?.timezone || 'UTC';
  const canCreate = user?.role === 'therapist';
  const goalMap = useMemo(() => new Map<string, Goal>((goals || []).map((goal) => [goal._id, goal] as const)), [goals]);
  const items = sessions || [];
  const lastSevenDays = Date.now() - 7 * 86400000;
  const lastThirtyDays = Date.now() - 30 * 86400000;
  const recent = items.filter((session) => new Date(session.date).getTime() >= lastSevenDays);
  const minutes = items.filter((session) => new Date(session.date).getTime() >= lastThirtyDays).reduce((sum, session) => sum + (session.durationMinutes || 0), 0);
  const goalsWorkedOn = new Set(items.flatMap((session) => session.goalIds || [])).size;

  async function remove(session: TherapySession) {
    const ok = await confirm({ title: 'Delete this session?', body: 'The session summary and notes will be removed. This cannot be undone.', confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await del(`/api/sessions/${session._id}`);
      toast('Session deleted');
      await mutateAll((key) => typeof key === 'string' && key.startsWith(`/api/children/${childId}`));
    } catch (e) {
      toast(errorMessage(e), 'bad');
    }
  }

  if (!child || !childId) return null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Care" title="Therapy sessions" subtitle={`Session notes and home practice for ${child.name}.`}
        actions={canCreate ? <Button icon={Plus} onClick={() => setFormSession(null)}>Log session</Button> : undefined} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Sessions in the last 7 days" value={recent.length} icon={CalendarDays} />
        <Stat label="Therapy time in the last 30 days" value={`${minutes} min`} icon={Clock3} tone="peach" />
        <Stat label="Goals worked on" value={goalsWorkedOn} icon={Target} tone="lilac" />
      </div>
      {error && !sessions ? <ErrorBox error={error} onRetry={() => mutate()} /> : null}
      {isLoading && !sessions ? (
        <div className="flex flex-col gap-3"><Skeleton className="h-36" /><Skeleton className="h-36" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No sessions recorded yet" action={canCreate ? <Button icon={Plus} onClick={() => setFormSession(null)}>Log the first session</Button> : undefined}>
          Your therapist can add session summaries and home practice here.
        </EmptyState>
      ) : (
        <Card className={cx('p-4 sm:p-5', error && 'opacity-70')}>
          <CardHeader title="Recent sessions" subtitle={`${items.length} ${items.length === 1 ? 'session' : 'sessions'}, newest first`} />
          <ul className="mt-4 flex flex-col gap-3">
            {items.map((session) => (
              <SessionCard key={session._id} session={session} tz={timezone} own={session.therapistId === user?.id}
                goals={goalMap} onEdit={() => setFormSession(session)} onDelete={() => remove(session)} />
            ))}
          </ul>
        </Card>
      )}
      {canCreate && formSession !== undefined ? (
        <SessionForm onClose={() => setFormSession(undefined)} childId={child._id} childName={child.name}
          session={formSession} goals={goals || []} timezone={timezone} />
      ) : null}
    </div>
  );
}

export default function SessionsPage() {
  return <RequireChild><SessionsInner /></RequireChild>;
}

