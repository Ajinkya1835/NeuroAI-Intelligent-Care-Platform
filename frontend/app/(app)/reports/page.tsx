'use client';
// Reports & export: a printable PDF progress report, an episodes spreadsheet, a full data export
// (parents), and a preview of the recent activity the report is built from.
import { useMemo, useState } from 'react';
import {
  Activity, Award, ClipboardCheck, Database, Download, FileSpreadsheet, FileText, History, Lock, MessageSquareText, Moon, Pencil, ShieldCheck,
  Stethoscope, Target, type LucideIcon
} from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, PageHeader, Segmented, Skeleton, cx } from '@/components/ui/core';
import { Field, Input } from '@/components/ui/form';
import { useToast } from '@/components/ui/overlay';
import { RequireChild } from '@/components/shell/app-shell';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { download, errorMessage } from '@/lib/api';
import { addDays, dayKeyOf, dayLabel, firstName, fmtTime, todayIn } from '@/lib/format';
import type { TimelineEvent } from '@/lib/types';

type Period = '30' | '90' | '180';
const PERIODS: { value: Period; label: string }[] = [{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '180', label: '6 months' }];

const REPORT_CONTENTS = [
  'Episodes: how many, how intense, the trend and a week-by-week chart',
  'Top triggers, times of day and what helped to calm down',
  'Goals with the latest therapist review and home practice scores',
  'Routines completed, average sleep and mood from daily check-ins',
  'Worksheets, home practice tasks and therapy session summaries',
  'Milestones and notes shared with the whole care team'
];

const TYPE_META: Record<string, { icon: LucideIcon; label: string; cls: string }> = {
  episode: { icon: Activity, label: 'Episode', cls: 'bg-peach-soft text-orange-800' },
  note: { icon: MessageSquareText, label: 'Note', cls: 'bg-brand-50 text-brand-700' },
  worksheet: { icon: Pencil, label: 'Worksheet', cls: 'bg-sun-soft text-amber-800' },
  review: { icon: Target, label: 'Goal review', cls: 'bg-emerald-50 text-emerald-800' },
  milestone: { icon: Award, label: 'Milestone', cls: 'bg-sun-soft text-amber-800' },
  session: { icon: Stethoscope, label: 'Session', cls: 'bg-lilac-soft text-violet-800' },
  homework: { icon: ClipboardCheck, label: 'Home practice', cls: 'bg-brand-50 text-brand-700' },
  checkin: { icon: Moon, label: 'Check-in', cls: 'bg-lilac-soft text-violet-800' }
};
const DEFAULT_META = { icon: History, label: 'Update', cls: 'bg-slate-100 text-slate-700' };
const slug = (name: string) => name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'child';

function groupByDay(events: TimelineEvent[], tz: string) {
  const groups: { day: string; items: TimelineEvent[] }[] = [];
  for (const e of events) {
    const day = dayKeyOf(e.ts, tz);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.items.push(e);
    else groups.push({ day, items: [e] });
  }
  return groups;
}

function ActivityFeed({ childId, tz }: { childId: string; tz: string }) {
  const { data, error, isLoading, mutate } = useChildApi<TimelineEvent[]>('/timeline?limit=30');
  const groups = useMemo(() => groupByDay(data || [], tz), [data, tz]);
  return (
    <Card>
      <CardHeader icon={History} title="Recent activity" subtitle="The latest 30 entries the report is built from" />
      {error ? <ErrorBox error={error} onRetry={() => mutate()} /> : null}
      {isLoading && !data ? <div className="flex flex-col gap-3"><Skeleton className="h-12" /><Skeleton className="h-12" /><Skeleton className="h-12" /></div> : null}
      {data && !data.length ? <EmptyState icon={History} title="Nothing recorded yet">Episodes, check-ins, notes and sessions will appear here as they are added.</EmptyState> : null}
      <div className="flex flex-col gap-5" key={childId}>
        {groups.map((g) => (
          <section key={g.day} aria-label={dayLabel(g.day, tz)}>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{dayLabel(g.day, tz)}</h3>
            <ol className="flex flex-col gap-2">
              {g.items.map((e) => {
                const meta = TYPE_META[e.type] || DEFAULT_META;
                const isPrivate = e.visibility === 'private' || e.private;
                return (
                  <li key={`${e.type}-${e.id}`} className="flex gap-3 rounded-xl border border-line-soft p-3">
                    <span className={cx('inline-flex size-9 shrink-0 items-center justify-center rounded-xl', meta.cls)} aria-hidden>
                      <meta.icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-ink">{e.title}</span>
                        {isPrivate ? <Badge tone="lilac" icon={Lock}>Private</Badge> : null}
                      </div>
                      {e.details ? <p className="mt-0.5 line-clamp-2 text-sm text-ink-2">{e.details}</p> : null}
                      <p className="mt-0.5 text-xs text-muted"><span className="sr-only">{meta.label}, </span>{meta.label} at {fmtTime(e.ts, tz)}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </Card>
  );
}

function ReportsInner() {
  const { user } = useAuth();
  const { child } = useChild();
  const toast = useToast();
  const [period, setPeriod] = useState<Period>('30');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState<'pdf' | 'csv' | 'json' | null>(null);
  
  if (!child) return null;
  const tz = child.timezone || 'Asia/Kolkata';
  const today = todayIn(tz);
  const isParent = user?.role === 'parent';
  const name = firstName(child.name);

  async function run(kind: 'pdf' | 'csv' | 'json', path: string, fallback: string, done: string) {
    setBusy(kind);
    try { await download(path, fallback); toast(done); } catch (e) { toast(errorMessage(e), 'bad'); } finally { setBusy(null); }
  }

  function downloadCsv() {
    if (from && to && from > to) { toast('The start date must be before the end date.', 'bad'); return; }
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const filename = `episodes-${slug(child!.name)}-${from || 'start'}-to-${to || today}.csv`;
    run('csv', `/api/children/${child!._id}/episodes.csv?${q}`, filename, 'Spreadsheet downloaded');
  }

  function downloadPdf() {
    const filename = `neuroai-report-${slug(child!.name)}-${period}-days.pdf`;
    run('pdf', `/api/children/${child!._id}/reports/progress?days=${period}`, filename, 'Report downloading');
  }

  function downloadJson() {
    const filename = `neuroai-${slug(child!.name)}-${today}.json`;
    run('json', `/api/children/${child!._id}/export`, filename, 'Data export downloaded');
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reports & export" eyebrow="Share or keep a record" subtitle={`Download a summary for appointments, or a full copy of ${name}'s records.`} />
      
      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader icon={FileText} title="Progress report" subtitle="A PDF to share with a therapist, doctor or school" />
          <p className="mb-4 text-sm text-ink-2">A clear summary of how things are going, including:</p>
          <ul className="mb-6 flex flex-col gap-2 text-sm text-ink-2">
            {REPORT_CONTENTS.map((s) => <li key={s} className="flex items-start gap-2"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand-600" />{s}</li>)}
          </ul>
          <Field label="Time period">
            <Segmented<Period> label="Time period" value={period} onChange={setPeriod} options={PERIODS} />
          </Field>
          <Button className="mt-4 w-full sm:w-auto" icon={Download} loading={busy === 'pdf'} onClick={downloadPdf}>Download PDF report</Button>
        </Card>

        <Card>
          <CardHeader icon={FileSpreadsheet} title="Spreadsheet" subtitle="Download episode logs to open in Excel or Google Sheets" />
          <div className="mb-4 grid gap-4 sm:grid-cols-2">
            <Field label="From" optional><Input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="To" optional><Input type="date" value={to} min={from || undefined} max={today} onChange={(e) => setTo(e.target.value)} /></Field>
          </div>
          <p className="mb-4 text-xs text-muted">Leave dates blank to export everything.</p>
          <Button variant="secondary" className="w-full sm:w-auto" icon={FileSpreadsheet} loading={busy === 'csv'} onClick={downloadCsv}>Download spreadsheet</Button>
        </Card>
      </div>

      {isParent ? (
        <Card className="border-brand-200 bg-brand-50/50">
          <CardHeader icon={Database} title="Your data" subtitle="A full copy of everything recorded" />
          <p className="mb-4 text-sm text-ink-2">Download everything about {name} as a single JSON file: profile, episodes, routines, check-ins, shared notes, goals, session summaries and home practice. Private therapist notes are not included.</p>
          <Button variant="secondary" icon={Download} loading={busy === 'json'} onClick={downloadJson}>Download all data (JSON)</Button>
        </Card>
      ) : null}

      <ActivityFeed childId={child._id} tz={tz} />
    </div>
  );
}

export default function ReportsPage() {
  return <RequireChild><ReportsInner /></RequireChild>;
}
