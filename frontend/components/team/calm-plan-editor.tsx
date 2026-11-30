'use client';
import { useState } from 'react';
import { Button, Card, CardHeader } from '@/components/ui/core';
import { ListEditor } from '@/components/ui/form';
import { Field, Input, Textarea } from '@/components/ui/form';
import { Modal, useToast } from '@/components/ui/overlay';
import { errorMessage, put } from '@/lib/api';

type CalmPlan = {
  warningSigns: string[]; helps: string[]; avoid: string[]; steps: string[]; safePlace: string; notes: string;
  updatedAt?: string; updatedBy?: string;
};
const EMPTY: CalmPlan = { warningSigns: [], helps: [], avoid: [], steps: [], safePlace: '', notes: '' };

export function CalmPlanEditor({ open, onClose, childId, childName, plan, suggestions = [], onSaved }: {
  open: boolean; onClose: () => void; childId: string; childName: string; plan?: Partial<CalmPlan>;
  suggestions?: string[]; onSaved: () => void;
}) {
  const toast = useToast();
  const [value, setValue] = useState<CalmPlan>(() => ({ ...EMPTY, ...plan, warningSigns: plan?.warningSigns || [], helps: plan?.helps?.length ? plan.helps : suggestions, avoid: plan?.avoid || [], steps: plan?.steps || [] }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const update = <K extends keyof CalmPlan>(key: K, next: CalmPlan[K]) => setValue((old) => ({ ...old, [key]: next }));
  async function save() {
    setSaving(true); setError('');
    try {
      await put(`/api/children/${childId}/calm-plan`, {
        warningSigns: value.warningSigns, helps: value.helps, avoid: value.avoid, steps: value.steps,
        safePlace: value.safePlace.trim(), notes: value.notes.trim()
      });
      onSaved(); onClose();
    } catch (e) { setError(errorMessage(e)); toast(errorMessage(e), 'bad'); }
    finally { setSaving(false); }
  }
  return <Modal open={open} onClose={onClose} title={`${childName}'s calm plan`} description="Use clear, practical steps that everyone on the care team can follow."
    footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={save}>Save calm plan</Button></>}>
    <div className="flex flex-col gap-4">
      <Card className="bg-brand-50/50"><CardHeader title="Build the plan together" subtitle="The child’s comfort and communication always come first." /></Card>
      <ListEditor label="Early warning signs" placeholder="Add a sign you may notice" value={value.warningSigns} onChange={(v) => update('warningSigns', v)} max={12} />
      <ListEditor label="What helps" placeholder="Add a helpful support" value={value.helps} onChange={(v) => update('helps', v)} max={12} />
      <ListEditor label="What to avoid" placeholder="Add something that can make things harder" value={value.avoid} onChange={(v) => update('avoid', v)} max={12} />
      <ListEditor label="Steps to follow" placeholder="Add one calm, practical step" value={value.steps} onChange={(v) => update('steps', v)} numbered max={12} />
      <Field label="Safe or quiet place" optional><Input maxLength={160} value={value.safePlace} onChange={(e) => update('safePlace', e.target.value)} placeholder="Where the child can take a break" /></Field>
      <Field label="Extra notes" optional><Textarea rows={3} maxLength={1000} value={value.notes} onChange={(e) => update('notes', e.target.value)} /></Field>
      {error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : null}
    </div>
  </Modal>;
}

