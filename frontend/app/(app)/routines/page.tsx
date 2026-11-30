'use client';
// Routines: predictable days, ticked off as they happen. Completion is read from the daily log
// (one entry per routine per local day), so nothing carries over from yesterday.
import { useState } from 'react';
import { useSWRConfig } from 'swr';
import { AlertTriangle, CalendarCheck, Check, Clock, Flame, LayoutGrid, Minus, Pause, Pencil, Plus, Save, Trash2, Undo2 } from 'lucide-react';
import { Badge, Button, ButtonLink, Card, CardHeader, EmptyState, ErrorBox, IconButton, PageHeader, Skeleton, Stat, cx } from '@/components/ui/core';
import { Field, Input, ListEditor, Switch, TextField } from '@/components/ui/form';
import { Modal, useConfirm, useToast } from '@/components/ui/overlay';
import { RequireChild } from '@/components/shell/app-shell';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { LIVE, useChildApi } from '@/lib/hooks';
import { del, errorMessage, patch, post, put } from '@/lib/api';
import { WEEKDAYS_MIN, WEEKDAYS_SHORT, dayLabel, weekdayOfKey } from '@/lib/format';
import type { LogStatus, RoutineItem, RoutineWeek } from '@/lib/types';

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const PRESETS = [
  { label: 'Every day', days: ALL_DAYS },
  { label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { label: 'Weekends', days: [0, 6] }
];
const CATEGORIES = ['Morning', 'Daytime', 'School', 'Afternoon', 'Evening', 'Night'];
const same = (a: number[], b: number[]) => a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i]);

function daysText(days: number[]) {
  const d = days.length ? days : ALL_DAYS;
  const preset = PRESETS.find((p) => same(p.days, d));
  if (preset) return preset.label;
  return [...d].sort().map((n) => WEEKDAYS_SHORT[n]).join(', ');
}

const STATUS_TEXT: Record<LogStatus, string> = { completed: 'done', skipped: 'skipped', pending: 'not logged', none: 'not logged' };

function DayCell({ date, tz, scheduled, status, isToday, interactive, onPick }: { date: string; tz: string; scheduled: boolean; status: LogStatus; isToday: boolean; interactive: boolean; onPick: () => void }) {
  const label = `${dayLabel(date, tz)}: ${scheduled ? STATUS_TEXT[status] : 'not scheduled'}`;
  const dot = !scheduled ? (
    <span className="inline-flex size-8 items-center justify-center rounded-full"><span className="size-1.5 rounded-full bg-line" /></span>
  ) : status === 'completed' ? (
    <span className="inline-flex size-8 items-center justify-center rounded-full bg-emerald-500 text-white"><Check className="size-4" /></span>
  ) : status === 'skipped' ? (
    <span className="inline-flex size-8 items-center justify-center rounded-full bg-amber-100 text-amber-800 ring-1 ring-amber-300"><Minus className="size-4" /></span>
  ) : (
    <span className="inline-flex size-8 items-center justify-center rounded-full border-2 border-dashed border-slate-300" />
  );
  const body = (
    <>
      <span className={cx('text-[11px] font-semibold', isToday ? 'text-brand-700' : 'text-muted')}>{WEEKDAYS_MIN[weekdayOfKey(date)]}</span>
      {dot}
      <span className={cx('text-[10px] tnum', isToday ? 'font-bold text-brand-700' : 'text-muted')}>{isToday ? 'Today' : Number(date.slice(8))}</span>
    </>
  );
  if (!interactive || !scheduled) {
    return <li className="flex flex-col items-center gap-1" aria-label={label} title={label}>{body}</li>;
  }
  return (
    <li>
      <button type="button" onClick={onPick} aria-label={`${label}. Change`} title={label}
        className="flex w-full flex-col items-center gap-1 rounded-xl py-1 transition-colors hover:bg-brand-50">
        {body}
      </button>
    </li>
  );
}

function RoutineCard({ r, today, tz, canEdit, busy, onLog, onPickDay, onEdit, onDelete }: {
  r: RoutineItem; today: string; tz: string; canEdit: boolean; busy: boolean;
  onLog: (status: 'completed' | 'skipped' | 'pending') => void; onPickDay: (date: string, status: LogStatus) => void; onEdit: () => void; onDelete: () => void;
}) {
  const doneToday = r.todayStatus === 'completed';
  const skippedToday = r.todayStatus === 'skipped';
  return (
    <Card as="article" className={cx('flex flex-col gap-4', !r.active && 'opacity-75')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold text-ink">{r.title}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            {r.scheduleTime ? <span className="inline-flex items-center gap-1 tnum"><Clock className="size-3.5" aria-hidden />{r.scheduleTime}</span> : null}
            {r.category ? <Badge tone="brand">{r.category}</Badge> : null}
            <span>{daysText(r.days)}</span>
            {!r.active ? <Badge tone="neutral" icon={Pause}>Paused</Badge> : null}
          </div>
        </div>
        {canEdit ? (
          <div className="flex shrink-0 gap-1">
            <IconButton icon={Pencil} label={`Edit ${r.title}`} onClick={onEdit} />
            <IconButton icon={Trash2} label={`Delete ${r.title}`} onClick={onDelete} className="hover:bg-rose-50 hover:text-rose-700" />
          </div>
        ) : null}
      </div>

      {r.steps.length ? (
        <ol className="flex flex-col gap-1.5">
          {r.steps.map((s, i) => (
            <li key={`${s}-${i}`} className="flex items-start gap-2.5 text-sm text-ink-2">
              <span className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">{i + 1}</span>{s}
            </li>
          ))}
        </ol>
      ) : null}
      {r.supports ? <p className="rounded-xl bg-sun-soft/70 px-3 py-2 text-sm text-amber-900"><span className="font-semibold">Support: </span>{r.supports}</p> : null}

      <div>
        <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Last 7 days</p>
        <ol className="grid grid-cols-7 gap-1" aria-label={`${r.title}, last 7 days`}>
          {r.week.map((w) => (
            <DayCell key={w.date} date={w.date} tz={tz} scheduled={w.scheduled} status={w.status} isToday={w.date === today}
              interactive={canEdit && r.active} onPick={() => onPickDay(w.date, w.status)} />
          ))}
        </ol>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
          <span className="inline-flex items-center gap-1.5"><Flame className={cx('size-4', r.streak ? 'text-orange-500' : 'text-muted')} aria-hidden />{r.streak ? `${r.streak}-day streak` : 'No streak yet'}</span>
          <span>{r.adherencePct === null ? 'Not tracked this week' : `${r.adherencePct}% done this week`}</span>
        </div>
        {r.active && r.scheduledToday ? (
          canEdit ? (
            doneToday || skippedToday ? (
              <div className="flex items-center gap-2">
                <Badge tone={doneToday ? 'good' : 'warn'} icon={doneToday ? Check : Minus}>{doneToday ? 'Done today' : 'Skipped today'}</Badge>
                <Button variant="ghost" size="sm" icon={Undo2} loading={busy} onClick={() => onLog('pending')}>Undo</Button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" icon={Minus} disabled={busy} onClick={() => onLog('skipped')}>Skip</Button>
                <Button size="sm" icon={Check} loading={busy} onClick={() => onLog('completed')}>Done</Button>
              </div>
            )
          ) : (
            <Badge tone={doneToday ? 'good' : skippedToday ? 'warn' : 'neutral'}>{doneToday ? 'Done today' : skippedToday ? 'Skipped today' : 'Not done yet today'}</Badge>
          )
        ) : r.active ? <span className="text-xs text-muted">Not scheduled today</span> : null}
      </div>
    </Card>
  );
}

interface FormState { title: string; scheduleTime: string; category: string; days: number[]; steps: string[]; supports: string; active: boolean }
const emptyForm: FormState = { title: '', scheduleTime: '', category: '', days: ALL_DAYS, steps: [], supports: '', active: true };

function RoutineForm({ open, onClose, childId, routine }: { open: boolean; onClose: () => void; childId: string; routine: RoutineItem | null }) {
  const [form, setForm] = useState<FormState>(emptyForm);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();
  const { mutate } = useSWRConfig();

  // load the routine into the form whenever the dialog opens for a different routine
  const key = open ? (routine ? routine._id : 'new') : null;
  if (key !== loadedFor) {
    setLoadedFor(key);
    if (key) {
      setError('');
      setForm(routine ? {
        title: routine.title, scheduleTime: routine.scheduleTime || '', category: routine.category || '', days: routine.days?.length ? routine.days : ALL_DAYS,
        steps: routine.steps || [], supports: routine.supports || '', active: routine.active
      } : emptyForm);
    }
  }

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));
  const toggleDay = (d: number) => set('days', form.days.includes(d) ? form.days.filter((x) => x !== d) : [...form.days, d].sort());

  async function save() {
    if (!form.title.trim()) { setError('Give the routine a name.'); return; }
    if (!form.days.length) { setError('Pick at least one day.'); return; }
    setSaving(true); setError('');
    const body = { title: form.title.trim(), scheduleTime: form.scheduleTime, category: form.category.trim(), days: form.days, steps: form.steps, supports: form.supports.trim(), active: form.active };
    try {
      if (routine) await patch(`/api/routines/${routine._id}`, body);
      else await post(`/api/children/${childId}/routines`, body);
      toast(routine ? 'Routine updated' : 'Routine added');
      await mutate((k) => typeof k === 'string' && k.startsWith(`/api/children/${childId}`));
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} size="lg" title={routine ? 'Edit routine' : 'Add a routine'}
      description="Short, predictable steps work best. Pictures or a visual schedule help too."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Save} loading={saving} onClick={save}>{routine ? 'Save changes' : 'Add routine'}</Button></>}>
      <div className="flex flex-col gap-5">
        <TextField label="Name" value={form.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Morning visual schedule"
          maxLength={120} data-autofocus />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Time" optional hint="Used to order the day and the visual schedule.">
            <Input type="time" value={form.scheduleTime} onChange={(e) => set('scheduleTime', e.target.value)} aria-label="Time" />
          </Field>
          <Field label="Part of the day" optional>
            <Input list="routine-categories" value={form.category} onChange={(e) => set('category', e.target.value)} placeholder="e.g. Morning" maxLength={40} aria-label="Part of the day" />
            <datalist id="routine-categories">{CATEGORIES.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
        </div>
        <Field label="Which days?">
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Days of the week">
              {ALL_DAYS.map((d) => {
                const on = form.days.includes(d);
                return (
                  <button key={d} type="button" aria-pressed={on} aria-label={WEEKDAYS_SHORT[d]} onClick={() => toggleDay(d)}
                    className={cx('h-11 rounded-xl border text-sm font-semibold transition-colors', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink-2 hover:border-brand-200')}>
                    {WEEKDAYS_SHORT[d].slice(0, 2)}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button key={p.label} type="button" onClick={() => set('days', p.days)}
                  className={cx('rounded-full border px-3 py-1 text-xs font-semibold transition-colors', same(p.days, form.days) ? 'border-brand-300 bg-brand-50 text-brand-800' : 'border-line bg-white text-ink-2 hover:bg-brand-50')}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        </Field>
        <Field label="Steps" optional hint="Up to 12 short steps, in order.">
          <ListEditor value={form.steps} onChange={(v) => set('steps', v)} placeholder="e.g. Brush teeth" label="Routine steps" numbered />
        </Field>
        <TextField label="Support that helps" optional value={form.supports} onChange={(e) => set('supports', e.target.value)}
          placeholder="e.g. Picture cards on the fridge" maxLength={200} />
        {routine ? <Switch checked={form.active} onChange={(v) => set('active', v)} label="Active" description="Paused routines keep their history but are not shown as due." /> : null}
        {error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p> : null}
      </div>
    </Modal>
  );
}

function RoutinesInner() {
  const { user } = useAuth();
  const { child } = useChild();
  const toast = useToast();
  const confirm = useConfirm();
  const { mutate } = useSWRConfig();
  const { data, error, isLoading, mutate: reload } = useChildApi<RoutineWeek>('/routines', LIVE);
  const [busy, setBusy] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RoutineItem | null>(null);
  const [dayEdit, setDayEdit] = useState<{ routine: RoutineItem; date: string; status: LogStatus } | null>(null);

  if (!child || !user) return null;
  const canEdit = user.role === 'parent';
  const childId = child._id;
  const tz = child.timezone;
  const refresh = () => mutate((k) => typeof k === 'string' && k.startsWith(`/api/children/${childId}`));

  async function log(r: RoutineItem, status: 'completed' | 'skipped' | 'pending', date?: string) {
    setBusy(r._id);
    try {
      await put(`/api/routines/${r._id}/log`, { status, ...(date ? { date } : {}) });
      await refresh();
      if (status === 'completed' && !date) toast('Nice work. Marked as done.');
      else if (date) toast(`${dayLabel(date, tz)} updated`);
    } catch (e) {
      toast(errorMessage(e), 'bad');
    } finally {
      setBusy(null);
    }
  }

  async function remove(r: RoutineItem) {
    const ok = await confirm({ title: `Delete "${r.title}"?`, body: 'Its history will be deleted too. If you only want to stop it for now, edit it and switch it to paused instead.', confirmLabel: 'Delete routine', danger: true });
    if (!ok) return;
    try {
      await del(`/api/routines/${r._id}`);
      toast('Routine deleted');
      await refresh();
    } catch (e) {
      toast(errorMessage(e), 'bad');
    }
  }

  const openForm = (r: RoutineItem | null) => { setEditing(r); setFormOpen(true); };
  const active = (data?.items || []).filter((r) => r.active);
  const paused = (data?.items || []).filter((r) => !r.active);
  const today = data?.date || '';

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Routines"
        subtitle={canEdit ? 'Predictable days help everyone. Tick routines off as they happen; tap a past day to fix it.' : `${child.name}'s routines, as the family tracks them.`}
        actions={
          <>
            <ButtonLink href={`/schedule/${childId}`} icon={LayoutGrid}>Visual schedule</ButtonLink>
            {canEdit ? <Button icon={Plus} onClick={() => openForm(null)}>Add routine</Button> : null}
          </>
        }
      />

      {error ? <ErrorBox error={error} onRetry={() => reload()} /> : null}

      {isLoading && !data ? (
        <div className="flex flex-col gap-4"><div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /><Skeleton className="h-24" /></div><Skeleton className="h-64" /></div>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Today" value={data.today.total ? `${data.today.done}/${data.today.total}` : '-'} hint={data.today.total ? 'routines done' : 'nothing scheduled'} icon={CalendarCheck} />
            <Stat label="This week" value={data.adherencePct === null ? '-' : `${data.adherencePct}%`} hint="of tracked routines done" tone="sun" />
            <Stat label="Best streak" value={data.bestStreak ? `${data.bestStreak} days` : '-'} icon={Flame} tone="peach" />
            <Stat label="Active routines" value={active.length} hint={paused.length ? `${paused.length} paused` : undefined} tone="lilac" />
          </div>

          {data.needsAttention.length ? (
            <Card className="border-amber-200 bg-amber-50/60">
              <CardHeader icon={AlertTriangle} title="Needs a little attention" subtitle="Skipped at least twice in the last two weeks" />
              <ul className="flex flex-col gap-1.5 text-sm text-ink-2">
                {data.needsAttention.map((n) => <li key={n._id}><span className="font-semibold text-ink">{n.title}</span>: skipped {n.skipped} times</li>)}
              </ul>
              <p className="mt-3 text-sm text-amber-900">Try simplifying the hardest step, moving the time, or adding a picture cue.</p>
            </Card>
          ) : null}

          {data.items.length === 0 ? (
            <EmptyState icon={CalendarCheck} title="No routines yet" action={canEdit ? <Button icon={Plus} onClick={() => openForm(null)}>Add the first routine</Button> : undefined}>
              {canEdit ? 'Start with one or two: a morning routine and a bedtime routine are a good place to begin.' : 'The family has not added routines yet.'}
            </EmptyState>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {active.map((r) => (
                <RoutineCard key={r._id} r={r} today={today} tz={tz} canEdit={canEdit} busy={busy === r._id}
                  onLog={(status) => log(r, status)} onPickDay={(date, status) => setDayEdit({ routine: r, date, status })}
                  onEdit={() => openForm(r)} onDelete={() => remove(r)} />
              ))}
            </div>
          )}

          {paused.length ? (
            <section aria-labelledby="paused-heading">
              <h2 id="paused-heading" className="mb-3 text-sm font-semibold text-ink-2">Paused routines</h2>
              <div className="grid gap-4 lg:grid-cols-2">
                {paused.map((r) => (
                  <RoutineCard key={r._id} r={r} today={today} tz={tz} canEdit={canEdit} busy={busy === r._id}
                    onLog={(status) => log(r, status)} onPickDay={(date, status) => setDayEdit({ routine: r, date, status })}
                    onEdit={() => openForm(r)} onDelete={() => remove(r)} />
                ))}
              </div>
            </section>
          ) : null}
        </>
      ) : null}

      {canEdit ? <RoutineForm open={formOpen} onClose={() => setFormOpen(false)} childId={childId} routine={editing} /> : null}

      <Modal open={!!dayEdit} onClose={() => setDayEdit(null)} size="sm"
        title={dayEdit ? `${dayEdit.routine.title}` : ''}
        description={dayEdit ? `${dayLabel(dayEdit.date, tz)}: currently ${STATUS_TEXT[dayEdit.status]}` : undefined}>
        {dayEdit ? (
          <div className="flex flex-col gap-2">
            {([
              { status: 'completed', label: 'Done', icon: Check },
              { status: 'skipped', label: 'Skipped', icon: Minus },
              { status: 'pending', label: 'Not logged', icon: Undo2 }
            ] as const).map((o) => {
              const current = o.status === 'pending' ? dayEdit.status === 'pending' || dayEdit.status === 'none' : dayEdit.status === o.status;
              return (
                <Button key={o.status} variant={current ? 'soft' : 'secondary'} size="lg" icon={o.icon} block disabled={busy === dayEdit.routine._id}
                  onClick={async () => { const d = dayEdit; setDayEdit(null); await log(d.routine, o.status, d.date); }}>
                  {o.label}{current ? ' (current)' : ''}
                </Button>
              );
            })}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default function RoutinesPage() {
  return <RequireChild><RoutinesInner /></RequireChild>;
}
