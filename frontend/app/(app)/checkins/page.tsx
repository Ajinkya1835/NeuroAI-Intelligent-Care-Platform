'use client';
import { useMemo, useState } from 'react';
import { CalendarDays, Moon, Pencil, Plus, Smile, Trash2 } from 'lucide-react';
import { Button, Card, CardHeader, EmptyState, ErrorBox, IconButton, PageHeader, Skeleton, Stat, cx } from '@/components/ui/core';
import { RequireChild } from '@/components/shell/app-shell';
import { CheckInForm } from '@/components/care/checkin-form';
import { ChartCard, ColumnChart, LineChart } from '@/components/charts';
import { useConfirm, useToast } from '@/components/ui/overlay';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { del, errorMessage } from '@/lib/api';
import { addDays, dayLabel, todayIn } from '@/lib/format';
import { MOODS } from '@/lib/options';
import type { Checkin, CheckinList } from '@/lib/types';

type Range = '14' | '30' | '60';
const RANGES: { value: Range; label: string }[] = [
  { value: '14', label: '2 weeks' }, { value: '30', label: '30 days' }, { value: '60', label: '60 days' }
];

function RangePicker({ value, onChange }: { value: Range; onChange: (value: Range) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Chart date range">
      {RANGES.map((range) => (
        <button key={range.value} type="button" aria-pressed={value === range.value} onClick={() => onChange(range.value)}
          className={cx('rounded-full border px-3 py-1.5 text-sm font-medium', value === range.value ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink-2 hover:bg-brand-50')}>
          {range.label}
        </button>
      ))}
    </div>
  );
}

function CheckinRow({ item, timezone, canEdit, onEdit, onDelete }: {
  item: Checkin; timezone: string; canEdit: boolean; onEdit: () => void; onDelete: () => void;
}) {
  const mood = item.mood == null ? null : MOODS[item.mood];
  return (
    <li className="rounded-xl border border-line p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <time className="text-sm font-semibold text-ink" dateTime={item.date}>{dayLabel(item.date, timezone)}</time>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-2">
            <span>{item.sleepHours == null ? 'Sleep not recorded' : `${item.sleepHours}h sleep`}</span>
            <span>{mood ? `${mood.face} ${mood.label}` : 'Mood not recorded'}</span>
            {item.sleepQuality != null ? <span>Sleep quality {item.sleepQuality}/5</span> : null}
            {item.appetite ? <span>Appetite: {item.appetite}</span> : null}
            {item.medsTaken != null ? <span>Medication: {item.medsTaken ? 'taken' : 'not taken'}</span> : null}
          </div>
          {item.notes ? <p className="mt-2 whitespace-pre-wrap text-sm text-muted">{item.notes}</p> : null}
        </div>
        {canEdit ? (
          <div className="flex shrink-0 gap-1">
            <IconButton icon={Pencil} label={`Edit check-in for ${item.date}`} onClick={onEdit} />
            <IconButton icon={Trash2} label={`Delete check-in for ${item.date}`} onClick={onDelete} />
          </div>
        ) : null}
      </div>
    </li>
  );
}

function CheckinsInner() {
  const { child, childId } = useChild();
  const { user } = useAuth();
  const [range, setRange] = useState<Range>('30');
  const [formDate, setFormDate] = useState<string | null>(null);
  const confirm = useConfirm();
  const toast = useToast();
  const { data, error, isLoading, isValidating, mutate } = useChildApi<CheckinList>(`/checkins?days=${range}`);
  const timezone = child?.timezone || user?.timezone || 'UTC';
  const canEdit = user?.role === 'parent' && !!child?.access.isParent;
  const today = data?.today || todayIn(timezone);
  const days = Number(range);
  const from = addDays(today, -(days - 1));
  const series = useMemo(() => data?.series || [], [data?.series]);
  const sleepSeries = series.flatMap((item) => item.sleepHours === null ? [] : [{ label: dayLabel(item.date, timezone), title: item.date, value: item.sleepHours }]);
  const moodSeries = series.map((item) => ({ label: dayLabel(item.date, timezone), title: item.date, value: item.mood }));
  const episodeSeries = series.map((item) => ({ label: dayLabel(item.date, timezone), value: item.episodes, title: item.date }));
  const hasSleep = sleepSeries.length > 0;
  const hasMood = series.some((item) => item.mood !== null);

  async function remove(item: Checkin) {
    const ok = await confirm({ title: 'Delete this check-in?', body: `The check-in from ${dayLabel(item.date, timezone)} will be removed.`, confirmLabel: 'Delete', danger: true });
    if (!ok) return;
    try {
      await del(`/api/children/${childId}/checkins/${item.date}`);
      toast('Check-in deleted');
      await mutate();
    } catch (e) {
      toast(errorMessage(e), 'bad');
    }
  }

  if (!child || !childId) return null;
  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Care" title="Sleep & mood" subtitle={`Daily check-ins for ${child.name}.`}
        actions={canEdit ? <Button icon={Plus} onClick={() => setFormDate(today)}>Add today's check-in</Button> : undefined} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Check-ins" value={data?.summary.count ?? 0} icon={CalendarDays} />
        <Stat label="Average sleep" value={data?.summary.avgSleep == null ? '-' : `${data.summary.avgSleep} h`} icon={Moon} tone="lilac" />
        <Stat label="Average mood" value={data?.summary.avgMood == null ? '-' : `${data.summary.avgMood}/5`} icon={Smile} tone="sun" />
      </div>
      {error && !data ? <ErrorBox error={error} onRetry={() => mutate()} /> : null}
      {isLoading && !data ? <div className="flex flex-col gap-3"><Skeleton className="h-64" /><Skeleton className="h-48" /></div> : null}
      {data && data.items.length === 0 ? (
        <EmptyState icon={Moon} title="No check-ins recorded yet" action={canEdit ? <Button icon={Plus} onClick={() => setFormDate(today)}>Add today's check-in</Button> : undefined}>
          A quick daily check-in helps connect sleep and mood with the rest of the care record.
        </EmptyState>
      ) : null}
      {data ? (
        <div aria-busy={isValidating} className={cx('flex flex-col gap-6 transition-opacity', isValidating && 'opacity-60')}>
          <Card className="p-4 sm:p-5">
            <CardHeader title="Trends" subtitle={`Daily records from ${dayLabel(from, timezone)} onwards`} action={<RangePicker value={range} onChange={setRange} />} />
            <div className="mt-5 grid gap-5 lg:grid-cols-2">
              <ChartCard title="Sleep" subtitle="Hours slept each night" table={{ columns: ['Date', 'Hours'], rows: series.map((item) => [dayLabel(item.date, timezone), item.sleepHours]) }} empty={hasSleep ? false : 'No sleep amounts recorded in this period.'}>
                <ColumnChart data={sleepSeries} unit="h" />
              </ChartCard>
              <ChartCard title="Mood" subtitle="Daily mood from 1 to 5" table={{ columns: ['Date', 'Mood'], rows: series.map((item) => [dayLabel(item.date, timezone), item.mood]) }} empty={hasMood ? false : 'No moods recorded in this period.'}>
                <LineChart data={moodSeries} yMin={1} yMax={5} unit="/5" />
              </ChartCard>
            </div>
            <div className="mt-5">
              <ChartCard title="Episodes" subtitle="Episodes logged on each check-in day" table={{ columns: ['Date', 'Episodes'], rows: series.map((item) => [dayLabel(item.date, timezone), item.episodes]) }}>
                <ColumnChart data={episodeSeries} unit="episodes" />
              </ChartCard>
            </div>
          </Card>
          {data.items.length ? (
            <Card className="p-4 sm:p-5">
              <CardHeader title="Daily check-ins" subtitle={`${data.items.length} recorded, newest first`} />
              <ul className="mt-4 flex flex-col gap-3">
                {data.items.map((item) => (
                  <CheckinRow key={item._id} item={item} timezone={timezone} canEdit={canEdit}
                    onEdit={() => setFormDate(item.date)} onDelete={() => remove(item)} />
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      ) : null}
      {canEdit && formDate ? (
        <CheckInForm open onClose={() => setFormDate(null)} childId={child._id} childName={child.name} date={formDate}
          existing={data?.items.find((item) => item.date === formDate) ?? null} timezone={timezone} />
      ) : null}
    </div>
  );
}

export default function CheckinsPage() {
  return <RequireChild><CheckinsInner /></RequireChild>;
}  
 