'use client';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { useSWRConfig } from 'swr';
import { Activity, Download, Heart, Pencil, Plus, Search, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { Button, Card, EmptyState, ErrorBox, IconButton, PageHeader, Skeleton, Stat, cx } from '@/components/ui/core';
import { Field, Input, Select } from '@/components/ui/form';
import { useConfirm, useToast } from '@/components/ui/overlay';
import { RequireChild, useShell } from '@/components/shell/app-shell';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { del, download, errorMessage } from '@/lib/api';
import { dayKeyOf, dayLabel, todayIn } from '@/lib/format';
import type { Episode, EpisodeList } from '@/lib/types';

function EpisodeCard({ e, tz, canEdit, onEdit, onDelete }: { e: Episode; tz: string; canEdit: boolean; onEdit: () => void; onDelete: () => void }) {
  const details = [];
  if (e.location) details.push(e.location);
  if (e.activity) details.push(e.activity);
  if (e.sensoryEnvironment) details.push(e.sensoryEnvironment);
  if (e.durationMinutes) details.push(`${e.durationMinutes} min`);

  return (
    <Card className="relative flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-ink">{e.trigger || 'Episode'}</h3>
            <span className={cx('rounded-full px-2 py-0.5 text-xs font-bold', e.intensity >= 4 ? 'bg-rose-100 text-rose-800' : e.intensity === 3 ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800')}>
              Intensity {e.intensity}/5
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted">{dayLabel(dayKeyOf(e.ts, tz), tz)}</p>
        </div>
        {canEdit ? (
          <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
            <IconButton icon={Pencil} label="Edit episode" onClick={onEdit} />
            <IconButton icon={Trash2} label="Delete episode" onClick={onDelete} className="hover:bg-rose-50 hover:text-rose-700" />
          </div>
        ) : null}
      </div>

      {(e.behaviors || []).length ? (
        <p className="text-sm text-ink-2"><span className="font-semibold text-ink">Behaviours:</span> {(e.behaviors || []).join(', ')}</p>
      ) : null}
      {(e.calmingInterventions || []).length ? (
        <p className="mt-2.5 flex items-start gap-1.5 text-sm text-emerald-800">
          <Heart className="mt-0.5 size-3.5 shrink-0" aria-hidden /><span><span className="font-semibold">What helped:</span> {e.calmingInterventions!.join(', ')}</span>
        </p>
      ) : null}
      {e.response ? <p className="mt-1.5 text-sm text-ink-2"><span className="font-semibold text-ink">What we did:</span> {e.response}</p> : null}
      {e.notes ? <p className="mt-2.5 whitespace-pre-line rounded-xl bg-canvas px-3 py-2 text-sm text-ink-2">{e.notes}</p> : null}
      {details.length ? <p className="mt-2 text-xs text-muted">{details.join(' · ')}</p> : null}
      <p className="mt-1 text-xs text-muted">Logged by {e.loggedByName || 'the care team'}</p>
    </Card>
  );
}

function EpisodesInner() {
  const { user } = useAuth();
  const { child } = useChild();
  const { logEpisode } = useShell();
  const confirm = useConfirm();
  const toast = useToast();
  const { mutate } = useSWRConfig();
  const tz = child?.timezone || 'Asia/Kolkata';
  const today = todayIn(tz);

  const [q, setQ] = useState('');
  const [qDebounced, setQDebounced] = useState('');
  const [trigger, setTrigger] = useState('');
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setQDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const qs = new URLSearchParams();
  if (qDebounced) qs.set('q', qDebounced);
  if (trigger) qs.set('trigger', trigger);
  if (min) qs.set('min', min);
  if (max) qs.set('max', max);
  if (from) qs.set('from', from);
  if (to) qs.set('to', to);
  const query = qs.toString();
  const { data, error, isLoading, mutate: reload } = useChildApi<EpisodeList>(`/episodes${query ? `?${query}` : ''}`);

  const activeFilters = [trigger, min, max, from, to].filter(Boolean).length + (qDebounced ? 1 : 0);
  const clearFilters = () => { setQ(''); setQDebounced(''); setTrigger(''); setMin(''); setMax(''); setFrom(''); setTo(''); };

  const items = useMemo(() => data?.items || [], [data]);
  const groups = useMemo(() => {
    const m = new Map<string, Episode[]>();
    items.forEach((e) => {
      const k = dayKeyOf(e.ts, tz);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(e);
    });
    return [...m.entries()];
  }, [items, tz]);

  if (!child || !user) return null;
  const canEdit = (e: Episode) => user.role === 'parent' || (!e.loggedBy && String(e.loggedBy) === user.id);

  async function remove(e: Episode) {
    const ok = await confirm({ title: 'Delete this episode?', body: 'It will be removed from patterns, insights and reports. This cannot be undone.', confirmLabel: 'Delete episode', danger: true });
    if (!ok) return;
    try {
      await del(`/api/episodes/${e._id}`);
      toast('Episode deleted');
      await mutate((k) => typeof k === 'string' && k.startsWith(`/api/children/${child!._id}`));
    } catch (err) {
      toast(errorMessage(err), 'bad');
    }
  }

  async function exportCsv() {
    setExporting(true);
    try {
      const p = new URLSearchParams();
      if (from) p.set('from', from);
      if (to) p.set('to', to);
      const slug = child!.name.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase();
      await download(`/api/children/${child!._id}/episodes.csv${p.toString() ? `?${p}` : ''}`, `episodes-${slug}.csv`);
      toast('CSV downloaded');
    } catch (err) {
      toast(errorMessage(err), 'bad');
    } finally {
      setExporting(false);
    }
  }

  const s = data?.summary;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Episodes"
        subtitle={`Every logged meltdown, shutdown or hard moment for ${child.name}. Patterns and insights are built from these.`}
        actions={
          <>
            <Button variant="secondary" icon={Download} loading={exporting} onClick={exportCsv}>Export CSV</Button>
            <Button icon={Plus} onClick={() => logEpisode()}>Log episode</Button>
          </>
        }
      />

      <section aria-label="Filters" className="flex flex-col gap-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search triggers, places, notes..." aria-label="Search episodes" className="pl-10" maxLength={60} />
          </div>
          <Button variant={showFilters || activeFilters ? 'soft' : 'secondary'} icon={SlidersHorizontal} onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters} className="h-11">
            <span className="hidden sm:inline">Filters</span>{activeFilters ? <span className="ml-0.5 rounded-full bg-brand-600 px-1.5 text-xs text-white">{activeFilters}</span> : null}
          </Button>
        </div>

        {showFilters ? (
          <Card className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Trigger">
              <Select value={trigger} onChange={(e) => setTrigger(e.target.value)} aria-label="Filter by trigger">
                <option value="">All triggers</option>
                {(data?.triggers || []).map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </Field>
            <Field label="Intensity">
              <div className="flex items-center gap-2">
                <Select value={min} onChange={(e) => setMin(e.target.value)} aria-label="Lowest intensity">
                  <option value="">Any</option>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n} disabled={!!max && n > Number(max)}>{n}</option>)}
                </Select>
                <span className="text-sm text-muted">to</span>
                <Select value={max} onChange={(e) => setMax(e.target.value)} aria-label="Highest intensity">
                  <option value="">Any</option>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n} disabled={!!min && n < Number(min)}>{n}</option>)}
                </Select>
              </div>
            </Field>
            <Field label="From">
              <Input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
            </Field>
            <Field label="To">
              <Input type="date" value={to} min={from || undefined} max={today} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
            </Field>
            {activeFilters ? (
              <div className="sm:col-span-2 lg:col-span-4">
                <Button variant="ghost" size="sm" icon={X} onClick={clearFilters}>Clear all filters</Button>
              </div>
            ) : null}
          </Card>
        ) : null}
      </section>

      {error ? <ErrorBox error={error} onRetry={() => reload()} /> : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={activeFilters ? 'Matching episodes' : 'Episodes'} value={s ? s.count : '-'} hint={activeFilters ? 'with these filters' : 'most recent first'} icon={Activity} />
        <Stat label="Average intensity" value={s?.avgIntensity ? '-' : '-'} hint={s?.avgIntensity ? 'out of 5' : undefined} tone="peach" />
        <Stat label="Average length" value={s?.avgDuration !== null && s?.avgDuration !== undefined ? `${s.avgDuration} min` : '-'} tone="sun" />
        <Stat label="Average recovery" value={s?.avgRecovery !== null && s?.avgRecovery !== undefined ? `${s.avgRecovery} min` : '-'} hint="until calm again" tone="lilac" />
      </div>

      {isLoading && !data ? (
        <div className="flex flex-col gap-3"><Skeleton className="h-32" /><Skeleton className="h-32" /><Skeleton className="h-32" /></div>
      ) : items.length === 0 ? (
        activeFilters ? (
          <EmptyState icon={Search} title="No episodes match these filters" action={<Button variant="secondary" icon={X} onClick={clearFilters}>Clear filters</Button>}>
            Try a wider date range or a different trigger.
          </EmptyState>
        ) : (
          <EmptyState icon={Activity} title="No episodes logged yet" action={<Button icon={Plus} onClick={() => logEpisode()}>Log the first episode</Button>}>
            When a hard moment happens, log it here, even briefly. After a week or two, NeuroAI can show what tends to trigger episodes and what helps.
          </EmptyState>
        )
      ) : (
        <div className={cx('flex flex-col gap-6 transition-opacity', isLoading && 'opacity-60')}>
          {groups.map(([day, list]) => (
            <section key={day} aria-labelledby={`day-${day}`}>
              <h2 id={`day-${day}`} className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-ink-2">
                {dayLabel(day, tz)}
                <span className="rounded-full bg-line-soft px-2 py-0.5 text-xs font-medium text-muted">{list.length}</span>
              </h2>
              <div className="flex flex-col gap-3">
                {list.map((e) => (
                  <EpisodeCard key={e._id} e={e} tz={tz} canEdit={canEdit(e)} onEdit={() => logEpisode(e)} onDelete={() => remove(e)} />
                ))}
              </div>
            </section>
          ))}
          {items.length >= 200 ? <p className="text-center text-xs text-muted">Showing the latest 200 episodes. Use the date filters or Export CSV to see older ones.</p> : null}
        </div>
      )}
    </div>
  );
}

function LogParam() {
  const { logEpisode } = useShell();
  useEffect(() => {
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('log') === '1') {
      logEpisode();
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, [logEpisode]);
  return null;
}

export default function EpisodesPage() {
  return (
    <RequireChild>
      <Suspense fallback={null}><LogParam /></Suspense>
      <EpisodesInner />
    </RequireChild>
  );
}
