'use client';
import { useId, useState } from 'react';
import { Button, Spinner } from '@/components/ui/core';
import { ChipPicker } from '@/components/ui/form';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Modal, useToast } from '@/components/ui/overlay';
import { errorMessage, patch } from '@/lib/api';
import { browserTimezone, todayIn } from '@/lib/format';
import type { ChildDetail } from '@/lib/types';

export interface ChildDraft {
  name: string; dob: string; pronouns: string; timezone: string; communication: string; notes: string;
  interests: string[]; primaryTriggers: string[]; calmingStrategies: string[]; dislikes: string[];
}
export type DraftErrors = Partial<Record<keyof ChildDraft, string>>;
export const emptyDraft = (timezone = browserTimezone()): ChildDraft => ({
  name: '', dob: '', pronouns: '', timezone, communication: '', notes: '', interests: [], primaryTriggers: [], calmingStrategies: [], dislikes: []
});
export const draftBody = (draft: ChildDraft) => ({
  name: draft.name.trim(), dob: draft.dob, pronouns: draft.pronouns.trim(), timezone: draft.timezone,
  communication: draft.communication.trim(), notes: draft.notes.trim(), interests: draft.interests,
  primaryTriggers: draft.primaryTriggers, calmingStrategies: draft.calmingStrategies, dislikes: draft.dislikes
});
export function validateDraft(draft: ChildDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (draft.name.trim().length < 2) errors.name = 'Enter at least 2 characters.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.dob) || new Date(`${draft.dob}T00:00:00`).getTime() > Date.now()) errors.dob = 'Choose a valid date of birth.';
  if (!draft.timezone.trim()) errors.timezone = 'Choose a timezone.';
  return errors;
}
const PRONOUNS = ['she/her', 'he/him', 'they/them', 'use my name'];
const INTEREST_IDEAS = ['Animals', 'Art', 'Balloons', 'Books', 'Building', 'Buses', 'Cars', 'Dance', 'Music', 'Puzzles', 'Trains', 'Water'];
const TRIGGERS = ['Loud Noise / Crowds', 'Bright lights', 'Routine interruption', 'Transitions', 'Waiting / Delays', 'Hunger', 'Tiredness', 'Unexpected touch'];
const CALMING = ['Noise Canceling Headphones', 'Weighted Blanket', 'Deep Breathing', 'Quiet Room', 'Favorite Toy', 'Squeeze ball', 'Visual timer'];
const TIMEZONES = ['UTC', 'Asia/Kolkata', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Australia/Sydney'];
function TimezoneSelect({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  return <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>{[...new Set([...TIMEZONES, value])].filter(Boolean).map((tz) => <option key={tz} value={tz}>{tz}</option>)}</Select>;
}

export function EditProfile({ child, onClose, onSaved }: { child: ChildDetail; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<ChildDraft>(() => ({
    ...emptyDraft(child.timezone || browserTimezone()), name: child.name, dob: String(child.dob || '').slice(0, 10),
    pronouns: child.pronouns || '', communication: child.communication || '', notes: child.notes || '',
    interests: child.interests || [], primaryTriggers: child.primaryTriggers || [],
    calmingStrategies: child.calmingStrategies || [], dislikes: child.dislikes || []
  }));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [apiError, setApiError] = useState('');
  const [saving, setSaving] = useState(false);
  async function save() {
    const next = validateDraft(draft); setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true); setApiError('');
    try { await patch(`/api/children/${child._id}`, draftBody(draft)); onSaved(); onClose(); }
    catch (e) { setApiError(errorMessage(e)); }
    finally { setSaving(false); }
  }
  return <Modal open onClose={onClose} title="Edit child profile" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={save}>Save profile</Button></>}>
    <ChildFields draft={draft} setDraft={setDraft} errors={errors} />
    {apiError ? <p role="alert" className="mt-3 text-sm text-rose-700">{apiError}</p> : null}
  </Modal>;
}

export function ChildFields({ draft, setDraft, errors = {}, showNotes = true }: { draft: ChildDraft; setDraft: (d: ChildDraft) => void; errors?: DraftErrors; showNotes?: boolean }) {
  const uid = useId();
  const value = draft;
  const set = <K extends keyof ChildDraft>(k: K, v: ChildDraft[K]) => setDraft({ ...value, [k]: v });
  const first = value.name.trim().split(' ')[0] || 'your child';
  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor={`${uid}-name`} error={errors.name}>
          <Input id={`${uid}-name`} value={value.name} onChange={(e) => set('name', e.target.value)} maxLength={80} autoComplete="off" aria-invalid={!!errors.name} required />
        </Field>
        <Field label="Date of birth" htmlFor={`${uid}-dob`} error={errors.dob}>
          <Input id={`${uid}-dob`} type="date" value={value.dob} max={todayIn()} onChange={(e) => set('dob', e.target.value)} aria-invalid={!!errors.dob} required />
        </Field>
        <Field label="Pronouns" htmlFor={`${uid}-pronouns`} optional error={errors.pronouns}>
          <Input id={`${uid}-pronouns`} list={`${uid}-pronoun-list`} value={value.pronouns} onChange={(e) => set('pronouns', e.target.value)} maxLength={30} placeholder="e.g. she/her" />
          <datalist id={`${uid}-pronoun-list`}>{PRONOUNS.map((p) => <option key={p} value={p} />)}</datalist>
        </Field>
        <Field label="Timezone" htmlFor={`${uid}-tz`} error={errors.timezone} hint="Days and times are shown in this timezone for everyone on the care team.">
          <TimezoneSelect id={`${uid}-tz`} value={value.timezone} onChange={(tz) => set('timezone', tz)} />
        </Field>
      </div>
      <Field label="How does your child communicate?" htmlFor={`${uid}-comm`} optional error={errors.communication} hint="For example: speaks in short sentences, uses picture cards, uses an AAC app, needs extra time to answer.">
        <Textarea id={`${uid}-comm`} value={value.communication} onChange={(e) => set('communication', e.target.value)} maxLength={500} rows={2} />
      </Field>
      <Field label={`What does ${first} enjoy?`} optional hint="Interests help NeuroAI suggest activities that fit.">
        <ChipPicker options={INTEREST_IDEAS} value={value.interests} onChange={(v) => set('interests', v)} label="Interests" max={20} />
      </Field>
      <Field label="Known triggers" optional hint="Things that often lead to a hard moment.">
        <ChipPicker options={TRIGGERS.filter((t) => t !== 'Unknown')} value={value.primaryTriggers} onChange={(v) => set('primaryTriggers', v)} label="Known triggers" max={20} />
      </Field>
      <Field label="What helps to calm down" optional>
        <ChipPicker options={CALMING} value={value.calmingStrategies} onChange={(v) => set('calmingStrategies', v)} label="Calming strategies" max={20} />
      </Field>
      <Field label="Dislikes" optional hint="Sounds, textures or situations to avoid. Type each one and press Enter.">
        <ChipPicker options={[]} value={value.dislikes} onChange={(v) => set('dislikes', v)} label="Dislikes" max={20} />
      </Field>
      {showNotes ? (
        <Field label="Anything else the care team should know?" htmlFor={`${uid}-notes`} optional error={errors.notes}>
          <Textarea id={`${uid}-notes`} value={value.notes} onChange={(e) => set('notes', e.target.value)} maxLength={2000} rows={3} />
        </Field>
      ) : null}
    </div>
  );
}
