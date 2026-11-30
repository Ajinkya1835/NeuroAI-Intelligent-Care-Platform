'use client';

// Therapist caseload: every child on the therapist's care teams, most in need of attention first.
import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowRight, ClipboardList, Search, Stethoscope, Target, TrendingDown, TrendingUp, Minus, Users } from 'lucide-react';
import { Avatar, Badge, Card, EmptyState, ErrorBox, PageHeader, Skeleton, Stat, cx } from '@/components/ui/core';
import { Input } from '@/components/ui/form';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { LIVE, useApi } from '@/lib/hooks';
import { fmtDate, relative } from '@/lib/format';
import type { CaseloadRow } from '@/lib/types';

const TREND = {
  improving: { icon: TrendingDown, label: 'Milder', cls: 'text-emerald-700' },
  worsening: { icon: TrendingUp, label: 'Rising', cls: 'text-rose-700' },
  steady: { icon: Minus, label: 'Steady', cls: 'text-ink-2' }
} as const;

export default function CaseloadPage() {
  const { user } = useAuth();
  const router = useRouter();
  const { setChildId } = useChild();
  const { data, error, isLoading, mutate } = useApi<CaseloadRow[]>(user?.role === 'therapist' ? '/api/therapist/caseload' : null, LIVE);
  const [q, setQ] = useState('');
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  const rows = useMemo(() => (data || []).filter((r) => (!q || `${r.name} ${r.parent || ''}`.toLowerCase().includes(q.toLowerCase())) &&
    (!onlyFlagged || r.flags.some((f) => f.level !== 'low'))), [data, q, onlyFlagged]);

  if (user?.role !== 'therapist') {
    return <EmptyState icon={ClipboardList} title="The caseload is for therapists">Parents can see everything about their child on the Today page.</EmptyState>;
  }

  const open = (id: string, path = '/dashboard') => { setChildId(id); router.push(path); };
  const all = data || [];
  const needAttention = all.filter((r) => r.flags.some((f) => f.level === 'high')).length;

  return (
    <div>
      <PageHeader eyebrow="Therapist" title="Your caseload" subtitle="Children whose families have added you to their care team. Those who may need attention come first." />
      {error ? <ErrorBox error={error} onRetry={() => mutate()} /> : null}
      {isLoading && !data ? <div className="grid gap-3 md:grid-cols-2"><Skeleton className="h-44" /><Skeleton className="h-44" /></div> : null}

      {data && !all.length ? (
        <EmptyState icon={Users} title="No children yet">When a parent adds your email address in NeuroAI (Notes &amp; team), the child appears here. Your email: <strong>{user.email}</strong></EmptyState>
      ) : null}

      {all.length ? (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Children" value={all.length} icon={Users} />
            <Stat label="Need attention" value={needAttention} hint="high-priority flags" icon={AlertTriangle} tone="peach" />
            <Stat label="Episodes this week" value={all.reduce((total, row) => total + row.episodes7d, 0)} hint="across your caseload" icon={TrendingUp} tone="sun" />
            <Stat label="Open home practice" value={all.reduce((total, row) => total + row.openHomework, 0)} icon={Target} tone="lilac" />
          </div>

          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by child or parent" aria-label="Search caseload" className="pl-9" />
            </div>
            <label className="inline-flex items-center gap-2 text-sm font-medium text-ink-2">
              <input type="checkbox" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} className="size-4 accent-brand-600" />Only children needing attention
            </label>
          </div>

          <ul className="grid gap-4 md:grid-cols-2">
            {rows.map((row) => {
              const trend = row.trend === 'improving' ? TREND.improving : row.trend === 'worsening' ? TREND.worsening : TREND.steady;
              const high = row.flags.some((flag) => flag.level === 'high');
              return (
                <li key={row._id}>
                  <Card className={cx('flex h-full flex-col', high && 'border-rose-200')}>
                    <div className="flex items-start gap-3">
                      <Avatar name={row.name} size="lg" />
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-lg font-semibold text-ink">{row.name}</h2>
                        <p className="text-sm text-muted">{row.age != null ? `${row.age} years` : ''}{row.parent ? ` · parent: ${row.parent}` : ''}</p>
                      </div>
                      {high ? <Badge tone="bad" icon={AlertTriangle}>Attention</Badge> : null}
                    </div>

                    {row.flags.length ? (
                      <ul className="mt-3 flex flex-wrap gap-1.5">
                        {row.flags.map((flag) => <li key={flag.text}><Badge tone={flag.level === 'high' ? 'bad' : flag.level === 'medium' ? 'warn' : 'neutral'}>{flag.text}</Badge></li>)}
                      </ul>
                    ) : <p className="mt-3 text-sm text-emerald-700">No flags this week.</p>}

                    <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
                      <div><dt className="text-xs text-muted">Episodes (7d)</dt><dd className="font-semibold text-ink">{row.episodes7d}{row.avgIntensity7d != null ? <span className="font-normal text-muted"> avg {row.avgIntensity7d}</span> : null}</dd></div>
                      <div><dt className="text-xs text-muted">Trend</dt><dd className={cx('flex items-center gap-1 font-semibold', trend.cls)}><trend.icon className="size-4" aria-hidden />{trend.label}</dd></div>
                      <div><dt className="text-xs text-muted">Routines</dt><dd className="font-semibold text-ink">{row.adherencePct == null ? '—' : `${row.adherencePct}%`}</dd></div>
                      <div><dt className="text-xs text-muted">Goals reached</dt><dd className="font-semibold text-ink">{row.goalsReached}/{row.goalsTotal}</dd></div>
                    </dl>

                    <p className="mt-3 text-xs text-muted">
                      Last session: {row.lastSession ? fmtDate(row.lastSession, undefined, { day: 'numeric', month: 'short' }) : 'none yet'} · Last goal review: {row.lastReview ? relative(row.lastReview) : 'none yet'}{row.openHomework ? ` · ${row.openHomework} open practice task${row.openHomework === 1 ? '' : 's'}` : ''}
                    </p>

                    <div className="mt-4 flex flex-wrap gap-2 border-t border-line-soft pt-4">
                      <button type="button" onClick={() => open(row._id)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-600 px-3 text-sm font-semibold text-white hover:bg-brand-700">Open<ArrowRight className="size-4" /></button>
                      <button type="button" onClick={() => open(row._id, '/sessions')} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:bg-brand-50"><Stethoscope className="size-4" />Log session</button>
                      <button type="button" onClick={() => open(row._id, '/goals')} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-semibold text-ink hover:bg-brand-50"><Target className="size-4" />Goals</button>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ul>
          {!rows.length ? <p className="py-10 text-center text-sm text-muted">No children match your filters.</p> : null}
        </>
      ) : null}
    </div>
  );
}
