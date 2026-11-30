'use client';
import { useState } from 'react';
import { Activity, AlertTriangle, CalendarCheck, Clock, Flame, Gauge, Hourglass, Info, Plus, Sun, X } from 'lucide-react';
import { Button, Card, CardHeader, EmptyState, ErrorBox, PageHeader, Skeleton, Stat } from '@/components/ui/core';
import { RequireChild, useShell } from '@/components/shell/app-shell';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { firstName, dayFmt } from '@/lib/format';
import type { Patterns } from '@/lib/types';
import { ChartCard, CalendarHeat, ColumnChart, HBarChart, HeatGrid, LineChart } from '@/components/charts';

const INTENSITY_LABELS = ['', 'Mild', 'Noticeable', 'Moderate', 'Severe', 'Extreme'];
const MONDAY_FIRST = [1, 2, 3, 4, 5, 6, 0];

type Range = '30' | '90' | '180';
function RangeFilter({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return (
    <div className="flex gap-2">
      {(['30', '90', '180'] as const).map((r) => (
        <button key={r} onClick={() => onChange(r)} className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${value === r ? 'bg-brand-600 text-white' : 'bg-white border border-line text-ink hover:bg-brand-50'}`}>
          {r === '30' ? '30 days' : r === '90' ? '90 days' : '6 months'}
        </button>
      ))}
    </div>
  );
}

function PatternsBody({ data, days }: { data: Patterns; days: number }) {
  const t = data.totals;
  const epDiff = t.episodes - t.previous;
  const intDiff = t.avgIntensity !== null && t.previousAvgIntensity !== null ? Math.round((t.avgIntensity - t.previousAvgIntensity) * 10) / 10 : null;
  const periodWord = days === 180 ? 'previous 6 months' : `previous ${days} days`;

  const rows = MONDAY_FIRST.map((i) => data.weekdayByPart.weekdays[i]);
  const values = MONDAY_FIRST.map((i) => data.weekdayByPart.grid[i] || []);
  const weekdays = MONDAY_FIRST.map((i) => data.weekdays[i]).filter(Boolean);
  const strategies = data.strategies.filter((s) => s.avgRecovery !== null);
  const daysWithEpisodes = [...data.daily].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <Stat label="Episodes" value={t.episodes} icon={Activity}
          delta={t.previous || t.episodes ? { text: epDiff === 0 ? `Same as ${periodWord}` : `${epDiff > 0 ? '+' : ''}${epDiff} vs ${periodWord}`, good: epDiff === 0 ? null : epDiff < 0 } : undefined} />
        <Stat label="Average intensity" value={t.avgIntensity ?? '-'} icon={Gauge} tone="peach"
          hint={t.avgIntensity !== null ? 'out of 5' : undefined}
          delta={intDiff !== null ? { text: intDiff === 0 ? 'No change' : `${intDiff > 0 ? '+' : ''}${intDiff} vs before`, good: intDiff === 0 ? null : intDiff < 0 } : undefined} />
        <Stat label="Calm days" value={t.calmDays} icon={Sun} tone="sun" hint={`of ${days} days had no episode`} />
        <Stat label="Longest calm streak" value={`${t.longestCalmStreak} ${t.longestCalmStreak === 1 ? 'day' : 'days'}`} icon={CalendarCheck} tone="lilac" />
        <Stat label="Average recovery" value={t.avgRecovery !== null ? `${t.avgRecovery} min` : '-'} icon={Hourglass} hint={t.avgDuration !== null ? `episodes last ~${t.avgDuration} min` : 'until calm again'} />
      </div>

      <ChartCard title="Episodes by day" subtitle="Darker squares mean more episodes that day"
        table={{ columns: ['Date', 'Episodes', 'Highest intensity'], rows: daysWithEpisodes.map((d) => [dayFmt(d.date), d.count, d.maxIntensity]) }}>
        <CalendarHeat days={data.daily.map((d) => ({ date: d.date, value: d.count }))} from={data.from} to={data.to} />
      </ChartCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="When episodes happen" subtitle={`Day of the week and time of day (${data.timezone})`}
          table={{ columns: ['Day', ...data.weekdayByPart.parts], rows: rows.map((r, i) => [r, ...data.weekdayByPart.parts.map((_, j) => values[i][j] ?? 0)]) }}>
          <HeatGrid rows={rows} cols={data.weekdayByPart.parts} values={values} />
        </ChartCard>

        <ChartCard title="Main triggers" subtitle="Episodes per trigger, with what helped fastest" empty={data.triggers.length ? false : 'No triggers recorded in this period.'}
          table={{
            columns: ['Trigger', 'Episodes', 'Avg intensity', 'Avg duration (min)', 'Quickest recovery with', 'Avg recovery (min)'],
            rows: data.triggers.map((x) => [x.name, x.count, x.avgIntensity, x.avgDuration, x.bestStrategy?.name ?? null, x.bestStrategy?.avgRecovery ?? null])
          }}>
          <HBarChart unit="episodes" data={data.triggers.slice(0, 8).map((x) => ({
            label: x.name, value: x.count,
            note: `Average intensity ${x.avgIntensity ?? '-'}/5${x.bestStrategy && x.bestStrategy.avgRecovery !== null ? `. Calm fastest with ${x.bestStrategy.name} (about ${x.bestStrategy.avgRecovery} min)` : ''}`
          }))} />
        </ChartCard>
      </div>

      <ChartCard title="What helped" subtitle="Average minutes until calm again, quickest first. Shorter is better."
        empty={strategies.length ? false : 'Record the calming strategies you use when logging episodes to see what works best.'}
        table={{ columns: ['Strategy', 'Avg recovery (min)', 'Times used', 'Avg intensity'], rows: data.strategies.map((s) => [s.name, s.avgRecovery, s.used, s.avgIntensity]) }}>
        <HBarChart unit="min" data={strategies.slice(0, 8).map((s) => ({ label: s.name, value: s.avgRecovery as number, note: `Used ${s.used} ${s.used === 1 ? 'time' : 'times'}, average intensity ${s.avgIntensity ?? '-'}/5` }))} />
      </ChartCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Places" subtitle="Where episodes happened" empty={data.locations.length ? false : 'No places recorded in this period.'}
          table={{ columns: ['Place', 'Episodes'], rows: data.locations.map((l) => [l.name, l.count]) }}>
          <HBarChart unit="episodes" data={data.locations.slice(0, 8).map((l) => ({ label: l.name, value: l.count }))} />
        </ChartCard>
        
        <ChartCard title="What it looked like" subtitle="Behaviours recorded during episodes" empty={data.behaviors.length ? false : 'No behaviours recorded in this period.'}
          table={{ columns: ['Behaviour', 'Times recorded'], rows: data.behaviors.map((b) => [b.name, b.count]) }}>
          <HBarChart unit="times" data={data.behaviors.slice(0, 8).map((b) => ({ label: b.name, value: b.count }))} />
        </ChartCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Intensity levels" subtitle="How many episodes at each level (1 mild to 5 severe)"
          table={{ columns: ['Level', 'Episodes'], rows: data.intensityLevels.map((l) => [`${l.level} - ${INTENSITY_LABELS[l.level] || ''}`, l.count]) }}>
          <ColumnChart unit="episodes" data={data.intensityLevels.map((l) => ({ label: String(l.level), value: l.count, title: `Intensity ${l.level} (${INTENSITY_LABELS[l.level] || ''})` }))} />
        </ChartCard>

        <ChartCard title="Days of the week" subtitle="Episodes on each weekday"
          table={{ columns: ['Day', 'Episodes'], rows: weekdays.map((w) => [w.name, w.count]) }}>
          <ColumnChart unit="episodes" data={weekdays.map((w) => ({ label: w.name, value: w.count }))} />
        </ChartCard>
      </div>

      <Card>
        <CardHeader icon={CalendarCheck} title="Routines and calmer days" subtitle="Episodes per day, depending on how many routines were done" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Stat label="Days with most routines done (80%+)" value={data.routineLink.onTrack.avgEpisodes ?? '-'} tone="sun"
            hint={`episodes a day, over ${data.routineLink.onTrack.days} ${data.routineLink.onTrack.days === 1 ? 'day' : 'days'}`} />
          <Stat label="Other tracked days" value={data.routineLink.slipping.avgEpisodes ?? '-'} tone="peach"
            hint={`episodes a day, over ${data.routineLink.slipping.days} ${data.routineLink.slipping.days === 1 ? 'day' : 'days'}`} />
        </div>
        <p className="mt-4 text-sm text-ink-2">{ruleReading(data)}</p>
        <p className="mt-1 text-xs text-muted">A link between two things does not prove one causes the other, but it is a useful place to start.</p>
      </Card>
    </div>
  );
}

function ruleReading(data: Patterns) {
  const onTrack = data.routineLink.onTrack.avgEpisodes;
  const slip = data.routineLink.slipping.avgEpisodes;
  if (onTrack === null || slip === null) return 'Not enough days with tracked routines to compare yet. Keep logging routines to see a link.';
  if (onTrack < slip) return 'On days with more routines completed, there were fewer episodes on average.';
  if (onTrack > slip) return 'On days with more routines completed, there were slightly more episodes on average.';
  return 'Routine completion did not change the average number of episodes in this period.';
}

function PatternsInner() {
  const { child } = useChild();
  const { logEpisode } = useShell();
  const [range, setRange] = useState<Range>('30');
  const days = Number(range);
  const { data, error, mutate, isLoading, isValidating } = useChildApi<Patterns>(`/patterns?days=${range}`);
  const name = firstName(child?.name);
  const stale = !!data && data.rangeDays !== days;

  return (
    <div>
      <PageHeader title="Patterns" eyebrow="Understand"
        subtitle={`When, where and why ${name}'s episodes happen, and what helps.`} />
      <div className="mb-6"><RangeFilter value={range} onChange={setRange} data={data} /></div>
      {error && !data ? <ErrorBox error={error} onRetry={() => mutate()} /> : null}
      {isLoading && !data ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" />
          <Skeleton className="h-56 md:col-span-3" /><Skeleton className="h-64 md:col-span-2" /><Skeleton className="h-64" />
        </div>
      ) : null}
      {data ? (
        <div aria-busy={isValidating || stale} className={cx('transition-opacity', (isValidating || stale) && 'opacity-60')}>
          {data.totals.episodes === 0 ? (
            <EmptyState icon={Activity} title={`No episodes in the last ${data.rangeDays === 180 ? '6 months' : `${data.rangeDays} days`}`}
              action={<Button icon={Plus} onClick={() => logEpisode()}>Log an episode</Button>}>
              {data.totals.previous
                ? `That is ${data.totals.calmDays} calm days. There were ${data.totals.previous} in the period before.`
                : `If there were hard moments, log them so patterns can be found. Even short ones help.`}
            </EmptyState>
          ) : <PatternsBody data={data} days={data.rangeDays} />}
        </div>
      ) : null}
    </div>
  );
}

export default function PatternsPage() {
  return <RequireChild><PatternsInner /></RequireChild>;
}
