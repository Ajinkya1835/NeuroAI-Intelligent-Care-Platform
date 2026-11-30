'use client';
// Daily check-in: last night's sleep, today's mood, appetite, medication. About 20 seconds.
import { useState } from 'react';
import { useSWRConfig } from 'swr';
import { Save } from 'lucide-react';
import { Button, cx } from '@/components/ui/core';
import { Field, NumberStepper, ScalePicker, Textarea } from '@/components/ui/form';
import { Modal, useToast } from '@/components/ui/overlay';
import { errorMessage, put } from '@/lib/api';
import { dayLabel } from '@/lib/format';
import { MOODS } from '@/lib/options';
import type { Checkin } from '@/lib/types';

const moodLabels = Object.fromEntries(Object.entries(MOODS).map(([k, v]) => [k, v.label]));
const moodFaces = Object.fromEntries(Object.entries(MOODS).map(([k, v]) => [k, v.face]));

export function CheckInForm({ open, onClose, childId, childName, date, existing, timezone }: { open: boolean; onClose: () => void; childId: string; childName: string; date: string; existing?: Checkin | null; timezone?: string }) {
  const [sleepHours, setSleepHours] = useState<number | null>(existing?.sleepHours ?? null);
  const [mood, setMood] = useState<number | null>(existing?.mood ?? null);
  const [sleepQuality, setQuality] = useState<number | null>(existing?.sleepQuality ?? null);
  const [appetite, setAppetite] = useState<'low' | 'normal' | 'high' | ''>(existing?.appetite ?? '');
  const [meds, setMeds] = useState<'yes' | 'no' | 'na'>(existing?.medsTaken == null ? 'na' : existing.medsTaken ? 'yes' : 'no');
  const [notes, setNotes] = useState(existing?.notes || '');
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const { mutate } = useSWRConfig();
  async function save() {
    setSaving(true);
    try {
      await put(`/api/children/${childId}/checkins/${date}`, {
        sleepHours, mood, sleepQuality, appetite,
        medsTaken: meds === 'na' ? null : meds === 'yes', notes: notes.trim()
      });
      toast(`Check-in saved for ${childName}`);
      await mutate((key) => typeof key === 'string' && key.startsWith(`/api/children/${childId}`));
      onClose();
    } catch (e) {
      toast(errorMessage(e), 'bad');
    } finally {
      setSaving(false);
    }
  }

  const appetiteOptions: { value: typeof appetite; label: string }[] = [
    { value: '', label: 'Not recorded' }, { value: 'low', label: 'Low' }, { value: 'normal', label: 'Normal' }, { value: 'high', label: 'High' }
  ];
  const medicationOptions: { value: typeof meds; label: string }[] = [
    { value: 'na', label: 'Not applicable' }, { value: 'yes', label: 'Taken' }, { value: 'no', label: 'Not taken' }
  ];

  return (
    <Modal open={open} onClose={onClose} title={`Check-in for ${childName}`} description={dayLabel(date, timezone)}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Save} loading={saving} onClick={save}>Save check-in</Button></>}>
      <div className="flex flex-col gap-5">
        <Field label="Sleep last night">
          <NumberStepper value={sleepHours} onChange={setSleepHours} min={0} max={16} step={0.5} label="Sleep hours" unit="hours" />
        </Field>
        <Field label="Mood today">
          <ScalePicker value={mood} onChange={setMood} label="Mood" labels={moodLabels} faces={moodFaces} />
        </Field>
        <Field label="Sleep quality" optional>
          <ScalePicker value={sleepQuality} onChange={setQuality} label="Sleep quality" labels={{ 1: 'Poor', 2: 'Low', 3: 'Okay', 4: 'Good', 5: 'Great' }} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Appetite</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Appetite">
            {appetiteOptions.map((option) => (
              <button key={option.value || 'none'} type="button" role="radio" aria-checked={appetite === option.value} onClick={() => setAppetite(option.value)}
                className={cx('rounded-full border px-3 py-2 text-sm', appetite === option.value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-ink-2 hover:bg-brand-50')}>{option.label}</button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-ink">Medication</legend>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Medication">
            {medicationOptions.map((option) => (
              <button key={option.value} type="button" role="radio" aria-checked={meds === option.value} onClick={() => setMeds(option.value)}
                className={cx('rounded-full border px-3 py-2 text-sm', meds === option.value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-ink-2 hover:bg-brand-50')}>{option.label}</button>
            ))}
          </div>
        </fieldset>
        <Field label="Notes" optional>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={500} placeholder="Anything worth remembering about today." />
        </Field>
      </div>
    </Modal>
  );
}
