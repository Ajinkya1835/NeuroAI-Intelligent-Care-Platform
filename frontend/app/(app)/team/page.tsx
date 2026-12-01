'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSWRConfig } from 'swr';
import { Lock, LogOut, Mail, MessageSquareText, Pencil, Phone, Plus, ShieldCheck, Trash2, UserMinus, UserPlus } from 'lucide-react';
import { Avatar, Badge, Button, Card, CardHeader, EmptyState, ErrorBox, IconButton, PageHeader, Skeleton, Tabs, cx } from '@/components/ui/core';
import { Field, Input, Textarea } from '@/components/ui/form';
import { useConfirm, useToast } from '@/components/ui/overlay';
import { RequireChild } from '@/components/shell/app-shell';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { useRefreshChild } from '@/components/grow/shared';
import { del, errorMessage, post } from '@/lib/api';
import { firstName, fmtDateTime, relative } from '@/lib/format';
import type { Contact, Note, Person } from '@/lib/types';
import { ContactForm } from '@/components/team/contact-form';

type Filter = 'all' | 'team' | 'private';

function NoteComposer({ childId, childName, isTherapist }: { childId: string; childName: string; isTherapist: boolean }) {
  const [text, setText] = useState('');
  const [visibility, setVisibility] = useState<'team' | 'private'>('team');
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const { mutate } = useSWRConfig();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setSaving(true);
    try {
      await post(`/api/children/${childId}/notes`, { text: text.trim(), visibility });
      setText('');
      toast('Note added');
      await mutate((k) => typeof k === 'string' && k.startsWith(`/api/children/${childId}`));
    } catch (err) {
      toast(errorMessage(err), 'bad');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 flex flex-col gap-3">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder={`Share an update about ${firstName(childName)}...`} maxLength={4000} rows={3} />
      <div className="flex items-center justify-between gap-2">
        {isTherapist ? (
          <div className="flex items-center gap-1">
            <Button type="button" size="sm" variant={visibility === 'team' ? 'soft' : 'ghost'} onClick={() => setVisibility('team')}>Shared</Button>
            <Button type="button" size="sm" variant={visibility === 'private' ? 'soft' : 'ghost'} onClick={() => setVisibility('private')} icon={Lock}>Private</Button>
          </div>
        ) : <span className="text-xs text-muted">Visible to the whole care team.</span>}
        <Button type="submit" size="sm" loading={saving} disabled={!text.trim()}>Add note</Button>
      </div>
    </form>
  );
}

function NotesCard({ childId, childName, tz }: { childId: string; childName: string; tz: string }) {
  const { user } = useAuth();
  const isTherapist = user?.role === 'therapist';
  const { data, error, isLoading, mutate } = useChildApi<Note[]>('/notes');
  const [filter, setFilter] = useState<Filter>('all');
  const confirm = useConfirm();
  const toast = useToast();
  const refresh = useRefreshChild(childId);
  const notes = data || [];
  const shown = notes.filter((n) => filter === 'all' || (filter === 'private' ? n.visibility === 'private' : n.visibility !== 'private'));

  async function remove(n: Note) {
    if (!(await confirm({ title: 'Delete this note?', body: 'It will be removed for everyone on the care team. This cannot be undone.', confirmLabel: 'Delete note', danger: true }))) return;
    try { await del(`/api/notes/${n._id}`); toast('Note deleted'); await refresh(); } catch (e) { toast(errorMessage(e), 'bad'); }
  }

  return (
    <Card>
      <CardHeader icon={MessageSquareText} title="Notes"
        subtitle={isTherapist ? 'Shared notes are read by the family. Private notes stay within the therapy team.' : `Updates shared by everyone caring for ${firstName(childName)}`} />
      <NoteComposer childId={childId} childName={childName} isTherapist={isTherapist} />
      
      <div className="mt-5">
        {isTherapist ? (
          <Tabs<Filter> value={filter} onChange={setFilter} tabs={[
            { value: 'all', label: 'All', count: notes.length },
            { value: 'team', label: 'Shared', count: notes.filter((n) => n.visibility !== 'private').length },
            { value: 'private', label: 'Private', count: notes.filter((n) => n.visibility === 'private').length }
          ]} />
        ) : null}
        
        {error ? <ErrorBox error={error} onRetry={() => mutate()} /> : isLoading && !data ? (
          <div className="flex flex-col gap-3"><Skeleton className="h-20" /><Skeleton className="h-20" /></div>
        ) : shown.length === 0 ? (
          <EmptyState icon={MessageSquareText} title={filter === 'private' ? 'No private notes yet' : 'No notes yet'}>
            {filter === 'private' ? 'Private notes are useful for clinical thoughts you are not ready to share.' : 'Share a short update after a good day, a hard moment, or a session.'}
          </EmptyState>
        ) : (
          <ul className="flex flex-col gap-3">
            {shown.map((n) => {
              const priv = n.visibility === 'private';
              const mine = !!user && n.authorId === user.id;
              return (
                <li key={n._id} className={cx('rounded-2xl border p-4', priv ? 'border-violet-200 bg-lilac-soft/40' : 'border-line-soft bg-white')}>
                  <div className="flex items-start gap-3">
                    <Avatar name={n.author} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="text-sm font-semibold text-ink">{n.author}</span>
                        {n.authorRole ? <Badge tone={n.authorRole === 'Therapist' ? 'brand' : 'neutral'}>{n.authorRole}</Badge> : null}
                        {priv ? <Badge tone="lilac" icon={Lock}>Private</Badge> : null}
                        <time dateTime={n.ts} title={fmtDateTime(n.ts, tz)} className="text-xs text-muted">{relative(n.ts)}</time>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-ink-2">{n.text}</p>
                    </div>
                    {mine ? <IconButton icon={Trash2} label="Delete note" onClick={() => remove(n)} className="-mr-2 -mt-1" /> : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}

function TeamCard({ childId, childName }: { childId: string; childName: string }) {
  const { user } = useAuth();
  const { refresh: refreshChildren } = useChild();
  const router = useRouter();
  const isParent = user?.role === 'parent';
  const { data, error, isLoading, mutate } = useChildApi<{ parent: Person | null; therapists: Person[] }>('/team');
  const [email, setEmail] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState('');
  const confirm = useConfirm();
  const toast = useToast();
  const refresh = useRefreshChild(childId);
  const child = firstName(childName);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setAdding(true); setAddError('');
    try {
      const t = await post<Person>(`/api/children/${childId}/team`, { email: email.trim() });
      setEmail('');
      toast(`${t.name} can now see ${child}'s records.`);
      await refresh();
    } catch (err) {
      setAddError(errorMessage(err));
    } finally {
      setAdding(false);
    }
  }

  async function removeTherapist(t: Person) {
    if (!(await confirm({ title: `Remove ${t.name}?`, body: `${t.name} will no longer see ${child}'s records. Their past notes stay in the record. You can add them again at any time.`, confirmLabel: 'Remove from team', danger: true }))) return;
    try { await del(`/api/children/${childId}/team/${t._id}`); toast(`${t.name} was removed from the care team`); await refresh(); } catch (err) { toast(errorMessage(err), 'bad'); }
  }

  async function leave() {
    if (!user) return;
    if (!(await confirm({ title: `Leave ${child}'s care team?`, body: `You will no longer see ${child}'s records. The family can add you again later.`, confirmLabel: 'Leave care team', danger: true }))) return;
    try {
      await del(`/api/children/${childId}/team/${user.id}`);
      toast(`You left ${child}'s care team`);
      await refreshChildren();
      router.push('/caseload');
    } catch (err) {
      toast(errorMessage(err), 'bad');
    }
  }

  const people = data ? [
    ...(data.parent ? [{ ...data.parent, role: 'Parent' as const }] : []),
    ...data.therapists.map((t) => ({ ...t, role: 'Therapist' as const }))
  ] : [];

  return (
    <Card>
      <CardHeader icon={ShieldCheck} title="Care team" subtitle={`Only these people can see ${child}'s records`} />
      {error ? <ErrorBox error={error} onRetry={() => mutate()} /> : isLoading && !data ? <Skeleton className="h-28" /> : (
        <ul className="flex flex-col gap-2">
          {people.map((p) => (
            <li key={`${p.role}-${p._id}`} className="flex items-center gap-3 rounded-xl border border-line-soft px-3 py-2.5">
              <Avatar name={p.name} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-sm font-semibold text-ink">{p.name}</span>
                  <Badge tone={p.role === 'Therapist' ? 'brand' : 'neutral'}>{p.role}</Badge>
                  {user && String(p._id) === user.id ? <span className="text-xs text-muted">(you)</span> : null}
                </div>
                {p.email ? <a href={`mailto:${p.email}`} className="block truncate text-xs text-brand-700 hover:underline">{p.email}</a> : null}
              </div>
              {isParent && p.role === 'Therapist' ? <IconButton icon={UserMinus} label={`Remove ${p.name}`} onClick={() => removeTherapist(p)} /> : null}
            </li>
          ))}
          {data && !data.therapists.length ? <li className="px-1 text-sm text-muted">No therapist has been added yet.</li> : null}
        </ul>
      )}

      {isParent ? (
        <form onSubmit={add} className="mt-5 border-t border-line-soft pt-4">
          <Field label="Add a therapist" htmlFor="add-therapist" error={addError || null}
            hint="Your therapist needs a NeuroAI therapist account. Ask them to sign up, then enter the email they used.">
            <div className="flex gap-2">
              <Input id="add-therapist" type="email" value={email} onChange={(e) => { setEmail(e.target.value); setAddError(''); }}
                placeholder="therapist@clinic.com" autoComplete="off" aria-invalid={!!addError} />
              <Button type="submit" icon={UserPlus} loading={adding} disabled={!email.trim()} className="shrink-0">Add</Button>
            </div>
          </Field>
        </form>
      ) : (
        <div className="mt-5 border-t border-line-soft pt-4">
          <p className="mb-3 text-xs text-muted">The family decides who is on the care team. You can leave if you no longer work with {child}.</p>
          <Button variant="secondary" icon={LogOut} onClick={leave}>Leave this care team</Button>
        </div>
      )}
    </Card>
  );
}

function ContactsCard({ childId, childName }: { childId: string; childName: string }) {
  const { user } = useAuth();
  const isParent = user?.role === 'parent';
  const { data, error, isLoading, mutate } = useChildApi<Contact[]>('/contacts');
  const [editing, setEditing] = useState<Contact | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();
  const refresh = useRefreshChild(childId);

  const openForm = (c: Contact | null) => { setEditing(c); setFormOpen(true); };
  async function remove(c: Contact) {
    if (!(await confirm({ title: `Delete ${c.name}?`, body: 'This removes the contact for everyone on the care team.', confirmLabel: 'Delete contact', danger: true }))) return;
    try { await del(`/api/contacts/${c._id}`); toast('Contact deleted'); await refresh(); } catch (err) { toast(errorMessage(err), 'bad'); }
  }

  return (
    <Card>
      <CardHeader icon={Phone} title="Contacts" subtitle="Teachers, doctors and other helpers"
        action={isParent ? <Button size="sm" variant="soft" icon={Plus} onClick={() => openForm(null)}>Add</Button> : undefined} />
      {error ? <ErrorBox error={error} onRetry={() => mutate()} /> : isLoading && !data ? <Skeleton className="h-28" /> : !(data || []).length ? (
        <p className="text-sm text-muted">{isParent ? `Add the people who help with ${firstName(childName)}, such as a teacher or doctor.` : 'No contacts have been added yet.'}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line-soft">
          {data!.map((c) => (
            <li key={c._id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
              <Avatar name={c.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">{c.name}{c.role ? <span className="ml-1.5 font-normal text-muted">{c.role}</span> : null}</p>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {c.phone ? <a href={`tel:${c.phone.replace(/[^0-9+]/g, '')}`} className="inline-flex items-center gap-1.5 text-brand-700 hover:underline"><Phone className="size-3.5" aria-hidden />{c.phone}</a> : null}
                  {c.email ? <a href={`mailto:${c.email}`} className="inline-flex min-w-0 items-center gap-1.5 text-brand-700 hover:underline"><Mail className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{c.email}</span></a> : null}
                </div>
                {c.notes ? <p className="mt-1 text-xs text-muted">{c.notes}</p> : null}
              </div>
              {isParent ? (
                <div className="-mr-2 flex shrink-0">
                  <IconButton icon={Pencil} label={`Edit ${c.name}`} onClick={() => openForm(c)} />
                  <IconButton icon={Trash2} label={`Delete ${c.name}`} onClick={() => remove(c)} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      
      {formOpen ? (
        <ContactForm key={editing?._id || 'new'} open={formOpen} onClose={() => setFormOpen(false)} childId={childId} contact={editing}
          onSaved={(msg) => { toast(msg); refresh(); }} />
      ) : null}
    </Card>
  );
}

function TeamInner() {
  const { child } = useChild();
  if (!child) return null;
  return (
    <div>
      <PageHeader eyebrow="Care team" title="Notes & team" subtitle={`Everyone caring for ${firstName(child.name)}: shared notes, contacts, and who can see these records.`} />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2"><NotesCard childId={child._id} childName={child.name} tz={child.timezone} /></div>
        <div className="flex flex-col gap-6">
          <TeamCard childId={child._id} childName={child.name} />
          <ContactsCard childId={child._id} childName={child.name} />
        </div>
      </div>
    </div>
  );
}

export default function TeamPage() {
  return <RequireChild><TeamInner /></RequireChild>;
}
