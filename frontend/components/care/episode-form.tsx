'use client';
import { useState } from 'react';
import { useSWRConfig } from 'swr';
import { ArrowLeft, ArrowRight, Save } from 'lucide-react';
import { Button } from '@/components/ui/core';
import { ChipPicker, Field, Input, NumberStepper, ScalePicker, Select, Textarea } from '@/components/ui/form';
import { Modal, useToast } from '@/components/ui/overlay';
import { errorMessage, patch, post } from '@/lib/api';
import { localInput } from '@/lib/format';
import type { Episode } from '@/lib/types';

// These should ideally come from @/lib/options, but I'm hardcoding them based on the screenshot context
const INTENSITY_LABELS = ['Mild', 'Noticeable', 'Moderate', 'Severe', 'Extreme'];
const TRIGGERS = ['Loud noise', 'Crowds', 'Transitions', 'Hunger', 'Tiredness'];
const LOCATIONS = ['Home', 'School', 'Outdoors', 'Car', 'Store'];
const CALMING = ['Deep pressure', 'Quiet space', 'Music', 'Movement', 'Deep breaths'];
const BEHAVIORS = ['Crying', 'Shouting', 'Hitting', 'Withdrawing', 'Running'];
const ENVIRONMENTS = ['Bright lights', 'Loud noise', 'Strong smells', 'Crowded', 'Messy'];
const HUNGER = ['Full', 'Satisfied', 'Peckish', 'Hungry', 'Starving'];
const AFTER = ['Happy', 'Calm', 'Tired', 'Sleepy', 'Hungry', 'Sad', 'Anxious', 'Irritable'];

export function EpisodeForm({ open, onClose, childId, childName, episode }: { open: boolean; onClose: () => void; childId: string; childName: string; episode?: Episode | null }) {
  const toast = useToast();
  const { mutate } = useSWRConfig();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => ({
    when: episode?.ts ? localInput(episode.ts) : localInput(new Date().toISOString()),
    intensity: episode?.intensity || 3,
    trigger: episode?.trigger || '',
    location: episode?.location || '',
    calmingInterventions: episode?.calmingInterventions || [],
    behaviors: episode?.behaviors || [],
    durationMinutes: episode?.durationMinutes || null,
    recoveryMinutes: episode?.recoveryMinutes || null,
    activity: episode?.activity || '',
    sensoryEnvironment: episode?.sensoryEnvironment || '',
    hungerLevel: episode?.hungerLevel || '',
    sleepHours: episode?.sleepHours || null,
    postEpisodeBehavior: episode?.postEpisodeBehavior || '',
    response: episode?.response || '',
    notes: episode?.notes || ''
  }));

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm(prev => ({ ...prev, [key]: value }));
  const triggers = episode?.trigger ? [episode.trigger] : [];

  async function save() {
    setSaving(true);
    try {
      const { when, ...fields } = form;
      const timestamp = new Date(when);
      if (Number.isNaN(timestamp.getTime())) { toast('Choose a valid date and time.', 'bad'); return; }
      const data = { ...fields, ts: timestamp.toISOString() };
      
      if (episode) {
      await patch(`/api/episodes/${episode._id}`, data);
      } else {
        await post(`/api/children/${childId}/episodes`, data);
      }
      
      toast(episode ? 'Episode updated' : 'Episode saved. Well done for logging it.');
      await mutate((key) => typeof key === 'string' && key.startsWith(`/api/children/${childId}`));
      onClose();
    } catch (e) {
      toast(errorMessage(e), 'bad');
    } finally {
      setSaving(false);
    }
  }

  const suggestions = [...new Set([...triggers, ...TRIGGERS])];

  return (
    <Modal open={open} onClose={onClose} size="lg" title={episode ? 'Edit episode' : `Log an episode for ${childName}`}
      description={step === 1 ? 'Step 1 of 2: the essentials. You can save now.' : 'Step 2 of 2: details help find patterns.'}
      footer={
        <>
          {step === 2 ? <Button variant="ghost" icon={ArrowLeft} onClick={() => setStep(1)}>Back</Button> : null}
          <span className="flex-1" />
          {step === 1 ? <Button variant="secondary" iconRight={ArrowRight} onClick={() => setStep(2)}>More details</Button> : null}
          <Button icon={Save} loading={saving} onClick={save}>{episode ? 'Save changes' : 'Save episode'}</Button>
        </>
      }>
      {step === 1 ? (
        <div className="flex flex-col gap-5">
          <Field label="How intense was it?">
            <ScalePicker value={form.intensity} onChange={(v) => set('intensity', v)} label="Intensity" labels={INTENSITY_LABELS} tone="heat" />
          </Field>
          <Field label="What seemed to trigger it?" hint="Pick one or type your own.">
            <Input list="trigger-options" value={form.trigger} onChange={(e) => set('trigger', e.target.value)} placeholder="e.g. Loud noise / Crowds" maxLength={80} />
            <datalist id="trigger-options">{suggestions.map((t) => <option key={t} value={t} />)}</datalist>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Where?">
              <Input list="location-options" value={form.location} onChange={(e) => set('location', e.target.value)} maxLength={80} />
              <datalist id="location-options">{LOCATIONS.map((t) => <option key={t} value={t} />)}</datalist>
            </Field>
            <Field label="When?"><Input type="datetime-local" value={form.when} max={localInput(new Date().toISOString())} onChange={(e) => set('when', e.target.value)} /></Field>
          </div>
          <Field label="What helped to calm down?" optional>
            <ChipPicker options={CALMING} value={form.calmingInterventions} onChange={(v) => set('calmingInterventions', v)} label="Calming strategies" />
          </Field>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <Field label="What did it look like?" optional>
            <ChipPicker options={BEHAVIORS} value={form.behaviors} onChange={(v) => set('behaviors', v)} label="Behaviours" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="How long did it last?"><NumberStepper value={form.durationMinutes} onChange={(v) => set('durationMinutes', v)} step={5} label="Duration in minutes" unit="min" /></Field>
            <Field label="Time to feel calm again"><NumberStepper value={form.recoveryMinutes} onChange={(v) => set('recoveryMinutes', v)} step={5} label="Recovery in minutes" unit="min" /></Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="What was happening?" optional><Input value={form.activity} onChange={(e) => set('activity', e.target.value)} placeholder="e.g. Lunch" maxLength={120} /></Field>
            <Field label="Environment" optional>
              <Select value={form.sensoryEnvironment} onChange={(e) => set('sensoryEnvironment', e.target.value)}>
                <option value="">Not sure</option>{ENVIRONMENTS.map((x) => <option key={x}>{x}</option>)}
              </Select>
            </Field>
            <Field label="Hunger" optional>
              <Select value={form.hungerLevel} onChange={(e) => set('hungerLevel', e.target.value)}>
                <option value="">Not sure</option>{HUNGER.map((x) => <option key={x}>{x}</option>)}
              </Select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Sleep last night" optional><NumberStepper value={form.sleepHours} onChange={(v) => set('sleepHours', v)} step={0.5} max={16} label="Sleep hours" unit="h" /></Field>
            <Field label="Afterwards" optional>
              <Select value={form.postEpisodeBehavior} onChange={(e) => set('postEpisodeBehavior', e.target.value)}>
                <option value="">Not sure</option>{AFTER.map((x) => <option key={x}>{x}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="What did you do?" optional><Input value={form.response} onChange={(e) => set('response', e.target.value)} placeholder="e.g. Moved to a quiet room" maxLength={300} /></Field>
          <Field label="Notes" optional><Textarea value={form.notes} onChange={(e) => set('notes', e.target.value)} maxLength={2000} placeholder="Anything else worth remembering" /></Field>
        </div>
      )}
    </Modal>
  );
}
