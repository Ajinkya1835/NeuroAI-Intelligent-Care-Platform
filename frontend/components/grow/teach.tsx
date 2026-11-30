'use client';
import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Badge, Button, IconButton, Meter } from '@/components/ui/core';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { Modal, useConfirm, useToast } from '@/components/ui/overlay';
import { api, del, errorMessage, upload } from '@/lib/api';
import type { Submission, Worksheet, WorksheetStats } from '@/lib/types';

export const LEVELS = [
  { value: 2, label: 'On their own' },
  { value: 1, label: 'With help' },
  { value: 0, label: 'Not yet' }
] as const;

type AttemptModalProps = {
  open: boolean; onClose: () => void; moduleSlug: string; worksheet: Worksheet; childId: string; childName: string; timezone: string; refresh: () => Promise<unknown>;
};

export function AttemptModal(props: AttemptModalProps) {
  return props.open ? <AttemptModalBody key={`${props.moduleSlug}:${props.worksheet.id}`} {...props} /> : null;
}

function AttemptModalBody({ open, onClose, moduleSlug, worksheet, childId, childName, timezone, refresh }: AttemptModalProps) {
  const toast = useToast();
  const [marks, setMarks] = useState<Record<string, number>>({});
  const [engagement, setEngagement] = useState('');
  const [minutes, setMinutes] = useState('');
  const [notes, setNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const complete = worksheet.items.every((item) => Number.isInteger(marks[item.id]));
  async function save() {
    if (!complete || busy) return;
    const form = new FormData();
    form.set('moduleSlug', moduleSlug); form.set('worksheetId', worksheet.id);
    form.set('marks', JSON.stringify(marks)); form.set('notes', notes.trim());
    if (engagement) form.set('engagement', engagement);
    if (minutes) form.set('minutes', minutes);
    if (file) form.set('file', file);
    setBusy(true); setError('');
    try {
      const res = await upload<{ percent: number }>('/api/children/' + childId + '/teaching/submissions', form);
      toast(`${childName}'s attempt saved (${res.percent}%)`);
      await refresh(); onClose();
    } catch (e) { setError(errorMessage(e)); }
    finally { setBusy(false); }
  }
  return <Modal open={open} onClose={onClose} title={`Record: ${worksheet.title}`} description={`${childName} · ${worksheet.area}`}
    footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!complete} onClick={save}>Save attempt</Button></>}>
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-2">{worksheet.goal}</p>
      {worksheet.items.map((item, index) => <Field key={item.id} label={`${index + 1}. ${item.prompt}`}>
        <div className="flex flex-wrap gap-2">{LEVELS.map((level) => <button key={level.value} type="button" aria-pressed={marks[item.id] === level.value} onClick={() => setMarks((m) => ({ ...m, [item.id]: level.value }))} className={`rounded-full border px-3 py-2 text-sm ${marks[item.id] === level.value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line hover:bg-canvas'}`}>{level.label}</button>)}</div>
      </Field>)}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Engagement" optional><Select value={engagement} onChange={(e) => setEngagement(e.target.value)}><option value="">Not recorded</option>{[1,2,3,4,5].map((n) => <option key={n} value={n}>{n}/5</option>)}</Select></Field>
        <Field label="Minutes" optional><Input type="number" min={0} max={180} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></Field>
      </div>
      <Field label="Notes" optional><Textarea rows={2} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <Field label="Photo or scan" optional hint="JPEG, PNG or PDF up to 10 MB."><Input type="file" accept="image/jpeg,image/png,application/pdf" onChange={(e) => setFile(e.target.files?.[0] || null)} /></Field>
      {error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : null}
    </div>
  </Modal>;
}

export function SubmissionRow({ submission, canDelete, onChange, timezone = 'UTC' }: { submission: Submission; canDelete: boolean; onChange: () => void; timezone?: string }) {
  const toast = useToast(); const confirm = useConfirm();
  async function remove() {
    if (!await confirm({ title: 'Delete this attempt?', body: 'Its linked progress and milestone will also be removed.', danger: true, confirmLabel: 'Delete attempt' })) return;
    try { await del(`/api/teaching/submissions/${submission.id}`); onChange(); }
    catch (e) { toast(errorMessage(e), 'bad'); }
  }
  return <div className="flex items-center justify-between gap-3 rounded-lg border border-line p-3">
    <div><p className="text-sm font-medium">{submission.worksheetTitle || submission.worksheetId}</p><p className="text-xs text-muted">{new Intl.DateTimeFormat('en', { timeZone: timezone, dateStyle: 'medium' }).format(new Date(submission.ts))} · {submission.percent}%</p></div>
    <div className="flex items-center gap-2"><Badge tone={submission.percent >= 80 ? 'good' : 'brand'}>{submission.percent}%</Badge>{canDelete ? <IconButton icon={Trash2} label="Delete attempt" onClick={remove} /> : null}</div>
  </div>;
}

export function WorksheetHistory({ childId, moduleSlug, worksheetId, tz, canDelete, refresh }: {
  childId: string; moduleSlug: string; worksheetId: string; tz: string; canDelete: boolean; refresh: () => Promise<unknown>;
}) {
  const [items, setItems] = useState<Submission[] | null>(null);
  const [error, setError] = useState('');
  const path = `/api/children/${childId}/teaching/submissions?moduleSlug=${encodeURIComponent(moduleSlug)}&worksheetId=${encodeURIComponent(worksheetId)}`;
  const load = async () => { try { setError(''); setItems(await api<Submission[]>(path)); } catch (e) { setError(errorMessage(e)); } };
  useEffect(() => {
    let live = true;
    setItems(null);
    setError('');
    api<Submission[]>(path)
      .then((items) => { if (live) setItems(items); })
      .catch((e) => { if (live) setError(errorMessage(e)); });
    return () => { live = false; };
  }, [path]);
  if (error) return <p role="alert" className="text-sm text-rose-700">{error}</p>;
  if (!items) return <p className="text-sm text-muted">Loading attempts…</p>;
  return items.length ? <div className="flex flex-col gap-2">{items.map((s) => <SubmissionRow key={s.id} submission={s} timezone={tz} canDelete={canDelete} onChange={async () => { await refresh(); await load(); }} />)}</div> : <p className="text-sm text-muted">No attempts recorded.</p>;
}

export function ProgressSummary({ stats }: { stats: WorksheetStats }) {
  return <div className="flex items-center gap-3"><Meter value={stats.best} label="Best worksheet score" /><span className="text-xs text-muted">{stats.attempts} attempts · best {stats.best}%</span></div>;
}
