'use client';
// Today: everything a parent (or therapist) needs at a glance, from one API call.
import { useState } from 'react';
import Link from 'next/link';
import { useSWRConfig } from 'swr';
import {
  Activity, ArrowRight, CalendarCheck, Check, ClipboardCheck, Lightbulb, MessageSquareText, Moon, Plus, ShieldAlert, Sparkles, Stethoscope,
  Target, TrendingDown, TrendingUp
} from 'lucide-react';
import { Badge, Button, ButtonLink, Card, CardHeader, EmptyState, ErrorBox, Meter, Skeleton, Stat, cx } from '@/components/ui/core';
import { useToast } from '@/components/ui/overlay';
import { RequireChild, useShell } from '@/components/shell/app-shell';
import { CheckinForm } from '@/components/care/checkin-form';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { LIVE, useChildApi } from '@/lib/hooks';
import { errorMessage, put } from '@/lib/api';
import { dayLabel, firstName, fmtDate, fmtDateTime, greeting, relative } from '@/lib/format';
import { MOODS } from '@/lib/options';
import type { Finding, Overview } from '@/lib/types';

const FINDING_TONE: Record<Finding['kind'], { tone: 'warn' | 'good' | 'info'; label: string }> = {
  watch: { tone: 'warn', label: 'Keep an eye on' },
  positive: { tone: 'good', label: 'Going well' },
  info: { tone: 'info', label: 'Good to know' }
};

function TodayRoutines({ data, childId, readOnly }: { data: Overview; childId: string; readOnly: boolean }) {
  const toast = useToast();
  const { mutate } = useSWRConfig();
  const [busy, setBusy] = useState<string | null>(null);
  const items = data.today.routines.items;

  async function toggle(id: string, done: boolean) {
    if (readOnly) return;
    setBusy(id);
    try {
      await put(`/api/children/${childId}/routines/${id}/log`, { status: done ? 'completed' : 'pending' });
      await mutate(`/api/children/${childId}/overview`);
    } catch (e) {
      toast(errorMessage(e), 'bad');
    } finally {
      setBusy(null);
    }
  }

  return (
    <Card>
      <CardHeader icon={CalendarCheck} title="Today's routines" subtitle={`${data.today.routines.done} of ${data.today.routines.total} done`} />
      {items.length === 0 ? (
        <p className="text-sm text-muted">No routines scheduled for today.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {items.map((item) => (
            <li key={item._id} className="flex items-center gap-3">
              <button
                onClick={() => toggle(item._id, item.status !== 'completed')}
                disabled={busy === item._id || readOnly}
                className={cx('flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors', item.status === 'completed' ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-transparent hover:border-brand-300')}
              >
                <Check className="size-4" />
              </button>
              <span className={cx('flex-1 text-sm', item.status === 'completed' ? 'text-muted line-through' : 'text-ink')}>{item.title}</span>
              <span className="text-xs text-muted">{item.scheduleTime}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function DashboardInner() {
  const { user } = useAuth();
  const { child } = useChild();
  const { logEpisode } = useShell();
  const [showCheckin, setShowCheckin] = useState(false);
  const { data, error, isLoading, mutate } = useChildApi<Overview>('/api/children/:id/overview');

  if (error) return <ErrorBox error={error} onRetry={() => mutate()} />;
  if (isLoading || !data || !child) return <div className="flex flex-col gap-4"><Skeleton className="h-32" /><Skeleton className="h-64" /></div>;

  const isParent = user?.role === 'parent';
  const first = firstName(child.name);
  const checkin = data.today.checkin;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">{greeting()}, {firstName(user?.name || '')}</h1>
        <p className="text-sm text-muted">Here is what's happening with {first} today.</p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <TodayRoutines data={data} childId={child._id} readOnly={!isParent} />

        <Card>
          <CardHeader icon={Moon} title="Sleep & mood" subtitle={checkin ? `Logged today` : 'Not logged yet'} action={!checkin && isParent ? <Button size="sm" onClick={() => setShowCheckin(true)}>Log</Button> : undefined} />
          {checkin ? (
            <div className="grid grid-cols-2 gap-4">
              <Stat label="Sleep" value={checkin.sleepHours ? `${checkin.sleepHours} hrs` : '-'} />
              <Stat label="Mood" value={checkin.mood ? MOODS.find(m => m.value === checkin.mood)?.label : '-'} />
            </div>
          ) : (
            <p className="text-sm text-muted">A quick check-in helps spot patterns.</p>
          )}
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader icon={Activity} title="Recent episodes" action={<ButtonLink href="/episodes" size="sm" variant="ghost">View all</ButtonLink>} />
          {data.episodes.last ? (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-ink">{data.episodes.last.trigger || 'Episode'}</span>
                <Badge tone={data.episodes.last.intensity > 3 ? 'warn' : 'neutral'}>Intensity {data.episodes.last.intensity}/5</Badge>
              </div>
              <p className="text-xs text-muted">{relative(data.episodes.last.ts)}</p>
              <div className="flex items-center gap-2 text-sm">
                {data.episodes.trend === 'improving' ? <TrendingDown className="size-4 text-emerald-600" /> : <TrendingUp className="size-4 text-rose-600" />}
                <span className="text-muted">{data.episodes.trend === 'improving' ? 'Getting milder' : 'Getting more intense'}</span>
              </div>
            </div>
          ) : (
            <EmptyState icon={Activity} title="No recent episodes" description="That's great news!" action={isParent ? <Button onClick={() => logEpisode()}>Log episode</Button> : undefined} />
          )}
        </Card>

        <Card>
          <CardHeader icon={Sparkles} title="Insights" action={<ButtonLink href="/insights" size="sm" variant="ghost">View all</ButtonLink>} />
          <ul className="flex flex-col gap-3">
            {data.findings.slice(0, 2).map((f, i) => {
              const tone = FINDING_TONE[f.kind];
              return (
                <li key={i} className="flex items-start gap-3">
                  <Lightbulb className={cx('mt-0.5 size-4 shrink-0', tone.tone === 'good' ? 'text-emerald-500' : tone.tone === 'warn' ? 'text-amber-500' : 'text-brand-500')} />
                  <div>
                    <p className="text-sm font-semibold text-ink">{f.title}</p>
                    <p className="text-xs text-muted">{f.detail}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      {showCheckin && <CheckinForm open={showCheckin} onClose={() => setShowCheckin(false)} childId={child._id} date={data.today.date} existing={checkin} onSaved={() => mutate()} />}
    </div>
  );
}

export default function DashboardPage() {
  return <RequireChild><DashboardInner /></RequireChild>;
}
