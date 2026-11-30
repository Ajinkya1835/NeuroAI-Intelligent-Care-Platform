'use client';
// Add or edit one contact (teacher, doctor, relative...). Parents only.
import { useId, useState } from 'react';
import { Save } from 'lucide-react';
import { Button, cx } from '@/components/ui/core';
import { Field, Input, Textarea } from '@/components/ui/form';
import { Modal } from '@/components/ui/overlay';
import { errorMessage, patch, post } from '@/lib/api';
import type { Contact } from '@/lib/types';

const ROLES = ['Therapist', 'Class teacher', 'Paediatrician', 'Speech therapist', 'Occupational therapist', 'School counsellor', 'Grandparent', 'Babysitter', 'Parent'];
const PHONE_RE = /^[0-9+()\-.\s]*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ContactDraft { name: string; role: string; phone: string; email: string; notes: string }
export const contactDraft = (c?: Contact | null): ContactDraft => ({ name: c?.name || '', role: c?.role || '', phone: c?.phone || '', email: c?.email || '', notes: c?.notes || '' });

/** Mount with a `key` that changes per contact so the draft starts fresh each time. */
export function ContactForm({ open, onClose, childId, contact, onSaved }: { open: boolean; onClose: () => void; childId: string; contact: Contact | null; onSaved: (msg: string) => void }) {
  const uid = useId();
  const [draft, setDraft] = useState<ContactDraft>(() => contactDraft(contact));
  const [errors, setErrors] = useState<Partial<Record<keyof ContactDraft, string>>>({});
  const [apiError, setApiError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof ContactDraft>(k: K, v: string) => setDraft((d) => ({ ...d, [k]: v }));

  async function save() {
    const e: Partial<Record<keyof ContactDraft, string>> = {};
    if (!draft.name.trim()) e.name = 'Please enter a name.';
    if (!PHONE_RE.test(draft.phone)) e.phone = 'Use digits, spaces and + ( ) - . only.';
    if (draft.email.trim() && !EMAIL_RE.test(draft.email.trim())) e.email = 'Please check the email address.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setSaving(true); setApiError('');
    const body = { name: draft.name.trim(), role: draft.role.trim(), phone: draft.phone.trim(), email: draft.email.trim(), notes: draft.notes.trim() };
    try {
      if (contact) await patch(`/api/contacts/${contact._id}`, body);
      else await post(`/api/children/${childId}/contacts`, body);
      onSaved(contact ? 'Contact updated' : 'Contact added');
      onClose();
    } catch (err) {
      setApiError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={contact ? `Edit ${contact.name}` : 'Add a contact'} description="Contacts with a phone number also appear under SOS for a quick call."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Save} loading={saving} onClick={save}>{contact ? 'Save changes' : 'Add contact'}</Button></>}>
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" htmlFor={`${uid}-name`} error={errors.name}>
            <Input id={`${uid}-name`} value={draft.name} onChange={(e) => set('name', e.target.value)} maxLength={80} aria-invalid={!!errors.name} />
          </Field>
          <Field label="Role" htmlFor={`${uid}-role`} optional>
            <Input id={`${uid}-role`} list={`${uid}-roles`} value={draft.role} onChange={(e) => set('role', e.target.value)} maxLength={60} placeholder="e.g. Class teacher" />
            <datalist id={`${uid}-roles`}>{ROLES.map((r) => <option key={r} value={r} />)}</datalist>
          </Field>
          <Field label="Phone" htmlFor={`${uid}-phone`} optional error={errors.phone} hint="Digits, spaces and + ( ) - .">
            <Input id={`${uid}-phone`} type="tel" inputMode="tel" value={draft.phone} onChange={(e) => set('phone', e.target.value)} maxLength={40} aria-invalid={!!errors.phone} placeholder="+91 98200 11122" />
          </Field>
          <Field label="Email" htmlFor={`${uid}-email`} optional error={errors.email}>
            <Input id={`${uid}-email`} type="email" value={draft.email} onChange={(e) => set('email', e.target.value)} maxLength={160} aria-invalid={!!errors.email} />
          </Field>
        </div>
        <Field label="Notes" htmlFor={`${uid}-notes`} optional hint="For example: best time to call, or which days they work with your child.">
          <Textarea id={`${uid}-notes`} value={draft.notes} onChange={(e) => set('notes', e.target.value)} maxLength={300} rows={2} />
        </Field>
        {apiError ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{apiError}</p> : null}
      </div>
    </Modal>
  );
}
