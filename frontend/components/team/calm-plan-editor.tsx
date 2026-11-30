'use client';
// Edit the child's calm plan (shown under SOS). Parents and therapists can both edit it.
import { useId, useState } from 'react';
import { Plus, Save } from 'lucide-react';
import { Button } from '@/components/ui/core';
import { Field, Input, ListEditor, Textarea } from '@/components/ui/form';
import { Modal } from '@/components/ui/overlay';
import { errorMessage, put } from '@/lib/api';
import type { CalmPlan } from '@/lib/types';

export type PlanDraft = Pick<CalmPlan, 'warningSigns' | 'helps' | 'avoid' | 'steps' | 'safePlace' | 'notes'>;
export const planDraft = (p: Partial<CalmPlan> | undefined): PlanDraft => ({
  warningSigns: p?.warningSigns || [], helps: p?.helps || [], avoid: p?.avoid || [], steps: p?.steps || [], safePlace: p?.safePlace || '',
  notes: p?.notes || ''
});

const LIMITS: Record<'warningSigns' | 'helps' | 'avoid' | 'steps', number> = { warningSigns: 120, helps: 120, avoid: 120, steps: 160 };
const LABELS: Record<keyof typeof LIMITS, string> = { warningSigns: 'Early warning signs', helps: 'What helps', avoid: 'Please avoid', steps: 'Steps to follow' };

/** Mount only while open (with a key) so the draft starts from the saved plan. */
export function CalmPlanEditor({ open, onClose, childId, childName, plan, suggestions, onSaved }: {
  open: boolean; onClose: () => void; childId: string; childName: string; plan: Partial<CalmPlan>; suggestions: string[]; onSaved: () => void;
}) {
  const uid = useId();
  const [draft, setDraft] = useState<PlanDraft>(() => planDraft(plan));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof PlanDraft>(k: K, v: PlanDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const unusedHelps = suggestions.filter((s) => !draft.helps.includes(s)).slice(0, 8);

  async function save() {
    for (const key of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
      const toolong = draft[key].find((item) => item.length > LIMITS[key]);
      if (toolong) { setError(`"${LABELS[key]}": keep each item under ${LIMITS[key]} characters.`); return; }
    }
    setSaving(true); setError('');
    try {
      await put(`/api/children/${childId}/calm-plan`, { ...draft, safePlace: draft.safePlace.trim(), notes: draft.notes.trim() });
      onSaved();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  const first = childName.split(' ')[0];
  return (
    <Modal open={open} onClose={onClose} size="lg" title={`${first}'s calm plan`}
      description="Write it so a grandparent, teacher or babysitter could follow it in a hard moment."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Save} loading={saving} onClick={save}>Save calm plan</Button></>}>
      <div className="flex flex-col gap-6">
        <Field label="Steps to follow, in order" hint="Short, concrete actions. These appear as numbered steps under SOS.">
          <ListEditor value={draft.steps} onChange={(v) => set('steps', v)} placeholder="e.g. Lower your voice and get down to eye level" label="Steps" numbered />
        </Field>

        <Field label="Early warning signs" hint={`What you notice before ${first} becomes overwhelmed.`}>
          <ListEditor value={draft.warningSigns} onChange={(v) => set('warningSigns', v)} placeholder="e.g. Covers ears, starts pacing" label="Early warning signs" />
        </Field>

        <Field label="What helps">
          <ListEditor value={draft.helps} onChange={(v) => set('helps', v)} placeholder="e.g. Noise-cancelling headphones" label="What helps" />
          {unusedHelps.length && draft.helps.length < 12 ? (
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted">From the profile:</span>
              {unusedHelps.map((s) => (
                <button key={s} type="button" onClick={() => set('helps', [...draft.helps, s])}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-brand-200 px-2.5 py-1 text-xs font-medium text-brand-700 hover:bg-brand-50">
                  <Plus className="size-3" aria-hidden />{s}
                </button>
              ))}
            </div>
          ) : null}
        </Field>

        <Field label="Please avoid">
          <ListEditor value={draft.avoid} onChange={(v) => set('avoid', v)} placeholder="e.g. Raising your voice, lots of questions" label="Please avoid" />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Safe place" htmlFor={`${uid}-place`} optional>
            <Input id={`${uid}-place`} value={draft.safePlace} onChange={(e) => set('safePlace', e.target.value)} maxLength={160} placeholder="e.g. Calm corner in the bedroom" />
          </Field>
        </div>

        <Field label="Other notes" htmlFor={`${uid}-notes`} optional>
          <Textarea id={`${uid}-notes`} value={draft.notes} onChange={(e) => set('notes', e.target.value)} maxLength={1000} rows={2} placeholder="e.g. Usually passes in 10 to 20 minutes" />
        </Field>

        {error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p> : null}
      </div>
    </Modal>
  );
}

