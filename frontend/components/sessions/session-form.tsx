'use client';
// Log or edit a therapy session (therapists only). Mount it only while open (with a `key`), so the
// form always starts from the session it edits.
import { useState } from 'react';
import { useSWRConfig } from 'swr';
import { Check, Lock, Save } from 'lucide-react';
import { Badge, Button, Segmented, cx } from '@/components/ui/core';
import { Checkbox, Field, Input, NumberStepper, Textarea } from '@/components/ui/form';
import { Modal, useToast } from '@/components/ui/overlay';
import { errorMessage, patch, post } from '@/lib/api';
import { addDays, dayKeyOf, fmtTime, todayIn } from '@/lib/format';
import { SESSION_TYPES } from '@/lib/options';
import type { Goal, TherapySession } from '@/lib/types';

type SessionType = TherapySession['type'];
const TYPE_OPTIONS = (Object.keys(SESSION_TYPES) as SessionType[]).map((value) => ({ value, label: SESSION_TYPES[value] }));
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Current local time in the family's timezone, rounded down to 5 minutes ("HH:MM"). */
function nowIn(tz: string) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number);
  return `${String(h % 24).padStart(2, '0')}:${String(Math.floor(m / 5) * 5).padStart(2, '0')}`;
}

export function SessionForm({ onClose, childId, childName, session, goals, timezone }: {
  onClose: () => void; childId: string; childName: string; session?: TherapySession | null; goals: Goal[]; timezone: string;
}) {
  const editing = !!session;
  const [date, setDate] = useState(() => (session ? dayKeyOf(session.date, timezone) : todayIn(timezone)));
  const [time, setTime] = useState(() => (session ? fmtTime(session.date, timezone) : nowIn(timezone)));
  const [durationMinutes, setDuration] = useState<number | null>(session ? session.durationMinutes ?? null : 45);
  const [type, setType] = useState<SessionType>(session?.type || 'clinic');
  const [goalIds, setGoalIds] = useState<string[]>(session?.goalIds || []);
  const [summary, setSummary] = useState(session?.summary || '');
  const [homePractice, setHomePractice] = useState(session?.homePractice || '');
  const [privateNotes, setPrivateNotes] = useState(session?.privateNotes || '');
  const [createHomework, setCreateHomework] = useState(false);
  const [homeworkDue, setHomeworkDue] = useState(() => addDays(todayIn(timezone), 7));
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const { mutate } = useSWRConfig();

  // archived goals stay selectable only if this session already used them
  const choices = goals.filter((g) => g.status !== 'archived' || goalIds.includes(g._id));
  const toggleGoal = (id: string) => setGoalIds((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  const valid = DAY_RE.test(date) && (time === '' || TIME_RE.test(time));

  async function save() {
    if (!valid) { toast('Please choose a valid date and time.', 'bad'); return; }
    setSaving(true);
    try {
      const body = { date, time: time || '10:00', durationMinutes, type, goalIds, summary, homePractice, privateNotes };
      if (editing) {
        await patch(`/api/sessions/${session!._id}`, body);
      } else {
        const withTask = createHomework && homePractice.trim().length > 0;
        await post(`/api/children/${childId}/sessions`, { ...body, createHomework: withTask, ...(withTask && DAY_RE.test(homeworkDue) ? { homeworkDue } : {}) });
      }
      toast(editing ? 'Session updated' : `Session saved. ${childName}'s family can now read the summary.`);
      await mutate((key) => typeof key === 'string' && key.startsWith(`/api/children/${childId}`));
      onClose();
    } catch (e) {
      toast(errorMessage(e), 'bad');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} size="lg" title={editing ? 'Edit session' : `Log a session with ${childName}`}
      description="The family sees the summary and home practice. Private notes stay with the therapists."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Save} loading={saving} disabled={!valid} onClick={save}>{editing ? 'Save changes' : 'Save session'}</Button></>}>
      <div className="flex flex-col gap-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date" htmlFor="session-date"><Input id="session-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></Field>
          <Field label="Start time" htmlFor="session-time"><Input id="session-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>
          <Field label="Duration"><NumberStepper value={durationMinutes} onChange={setDuration} step={5} max={600} label="Duration in minutes" unit="min" /></Field>
        </div>

        <Field label="Where did it happen?">
          <div className="overflow-x-auto pb-1"><Segmented<SessionType> label="Session type" size="sm" value={type} onChange={setType} options={TYPE_OPTIONS} /></div>
        </Field>

        <Field label="Goals worked on" optional hint={choices.length ? 'Tap to select. Linked goals appear on the session card.' : undefined}>
          {choices.length ? (
            <div role="group" aria-label="Goals worked on" className="flex flex-wrap gap-2">
              {choices.map((g) => {
                const on = goalIds.includes(g._id);
                return (
                  <button key={g._id} type="button" aria-pressed={on} onClick={() => toggleGoal(g._id)}
                    className={cx('inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-left text-sm font-medium transition-colors', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink-2 hover:border-brand-200 hover:bg-brand-50')}>
                    {on ? <Check className="size-3.5 shrink-0" aria-hidden /> : null}
                    <span>{g.title}</span>
                    <span className={cx('text-xs', on ? 'text-brand-100' : 'text-muted')}>{g.area}</span>
                  </button>
                );
              })}
            </div>
          ) : <p className="text-sm text-muted">No goals yet. Add goals on the Goals page to link them to sessions.</p>}
        </Field>

        <Field label="Summary for the family" htmlFor="session-summary" hint="Written for the parent: what you worked on, what went well, what to watch for.">
          <Textarea id="session-summary" rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={4000}
            placeholder="e.g. We practised waiting with a visual timer. Waited 2 minutes calmly twice." />
        </Field>

        <Field label="Home practice" htmlFor="session-practice" optional hint="Shown to the family with this session.">
          <Textarea id="session-practice" rows={3} value={homePractice} onChange={(e) => setHomePractice(e.target.value)} maxLength={2000}
            placeholder="e.g. Use the visual timer before the swings, 3 times this week." />
        </Field>

        {!editing ? (
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-canvas/60 p-4">
            <Checkbox checked={createHomework} onChange={setCreateHomework} label={<span>Also add the home practice as a task <span className="text-muted">(appears under Home practice)</span></span>} />
            {createHomework ? (
              homePractice.trim() ? (
                <Field label="Task due" htmlFor="session-due" className="sm:max-w-xs"><Input id="session-due" type="date" value={homeworkDue} min={todayIn(timezone)} onChange={(e) => setHomeworkDue(e.target.value)} /></Field>
              ) : <p className="text-sm text-amber-800">Write the home practice above to create a task from it.</p>
            ) : null}
          </div>
        ) : null}

        <div className="rounded-2xl border border-lilac/60 bg-lilac-soft/60 p-4">
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Lock className="size-4 text-violet-800" aria-hidden />
            <label htmlFor="session-private" className="text-sm font-semibold text-ink">Private notes</label>
            <Badge tone="lilac" icon={Lock}>Only therapists see this</Badge>
          </div>
          <Textarea id="session-private" rows={3} value={privateNotes} onChange={(e) => setPrivateNotes(e.target.value)} maxLength={4000}
            placeholder="Clinical observations for the care team." aria-describedby="session-private-hint" />
          <p id="session-private-hint" className="mt-1.5 text-xs text-ink-2">Never shown to the family, and never included in reports or exports.</p>
        </div>
      </div>
    </Modal>
  );
}
