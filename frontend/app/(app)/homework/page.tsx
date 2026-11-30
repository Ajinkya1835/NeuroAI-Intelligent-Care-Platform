'use client';
// Home practice: short tasks the therapist sets between sessions; the parent ticks them off with
// an optional note, and the therapist is notified.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { CalendarDays, CheckCircle2, ClipboardCheck, ListChecks, Pencil, Plus, Puzzle, RotateCcw, Trash2 } from 'lucide-react';
import { Badge, Button, Card, EmptyState, ErrorBox, IconButton, PageHeader, Skeleton, Tabs, cx } from '@/components/ui/core';
import { Field, Input, Textarea } from '@/components/ui/form';
import { Modal, useConfirm, useToast } from '@/components/ui/overlay';
import { RequireChild } from '@/components/shell/app-shell';
import { useRefreshChild } from '@/components/grow/shared';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { del, errorMessage, patch, post } from '@/lib/api';
import { dayLabel, firstName, relative, todayIn } from '@/lib/format';
import type { Assignment } from '@/lib/types';

type Kind = Assignment['kind'];
const KIND: Record<Kind, { label: string; icon: typeof ListChecks }> = {
  custom: { label: 'Task', icon: ListChecks },
  worksheet: { label: 'Worksheet', icon: Pencil },
  activity: { label: 'Activity', icon: Puzzle }
};

// Modals mount their form only while open, so every opening starts from fresh state.
type TaskModalProps = { open: boolean; onClose: () => void; childId: string; task: Assignment | null; today: string; refresh: () => Promise<unknown> };
function TaskModal(props: TaskModalProps) {
  return props.open ? <TaskModalBody {...props} /> : null;
}

function TaskModalBody({ onClose, childId, task, today, refresh }: TaskModalProps) {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState(task?.title || '');
  const [details, setDetails] = useState(task?.details || '');
  const [dueDate, setDueDate] = useState(task?.dueDate || '');
  const [error, setError] = useState('');

  async function save() {
    if (!title.trim()) { setError('Please add a title.'); return; }
    setSaving(true); setError('');
    try {
      const body = { title: title.trim(), details: details.trim(), dueDate: dueDate || undefined };
      if (task) await patch(`/api/assignments/${task._id}`, body);
      else await post(`/api/children/${childId}/assignments`, { ...body, kind: 'custom' });
      toast(task ? 'Task updated' : 'Task created');
      await refresh();
      onClose();
    } catch (e) { setError(errorMessage(e)); } finally { setSaving(false); }
  }

  return (
    <Modal open onClose={onClose} title={task ? 'Edit task' : 'New home practice'} size="md"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={save}>{task ? 'Save changes' : 'Create task'}</Button></>}>
      <div className="flex flex-col gap-4">
        <Field label="Task title" htmlFor="task-title" error={error || null}>
          <Input id="task-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Practise waiting with the timer" />
        </Field>
        <Field label="Details" optional htmlFor="task-details">
          <Textarea id="task-details" value={details} onChange={(e) => setDetails(e.target.value)} rows={3} placeholder="Any specific instructions or notes." />
        </Field>
        <Field label="Due date" optional htmlFor="task-due">
          <Input id="task-due" type="date" value={dueDate} min={today} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

type CompleteModalProps = { task: Assignment | null; onClose: () => void; refresh: () => Promise<unknown>; childName: string };
function CompleteModal({ task, onClose, refresh, childName }: CompleteModalProps) {
  return task ? <CompleteModalBody key={task._id} task={task} onClose={onClose} refresh={refresh} childName={childName} /> : null;
}

function CompleteModalBody({ task, onClose, refresh, childName }: CompleteModalProps & { task: Assignment }) {
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const toast = useToast();

  async function complete() {
    setSaving(true); setError('');
    try {
      await post(`/api/assignments/${task._id}/complete`, { note: note.trim() });
      await refresh();
      toast('Practice marked complete');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Mark practice complete" size="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={complete}>Save</Button></>}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-2">Add a note about how {childName} completed {task.title}.</p>
        <Field label="Note for the therapist" optional htmlFor="completion-note">
          <Textarea id="completion-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} />
        </Field>
        {error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : null}
      </div>
    </Modal>
  );
}

function TaskCard({ a, tz, today, isParent, isTherapist, onDone, onReopen, onEdit, onDelete }: {
  a: Assignment; tz: string; today: string; isParent: boolean; isTherapist: boolean; onDone: () => void; onReopen: () => void; onEdit: () => void; onDelete: () => void;
}) {
  const isOverdue = a.status === 'open' && a.dueDate && a.dueDate < today;
  const meta = KIND[a.kind] || KIND.custom;

  return (
    <Card as="li" className={cx('flex flex-col gap-3 p-4', a.status === 'done' && 'opacity-60 bg-canvas')}>
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className={cx('mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg', a.status === 'done' ? 'bg-emerald-100 text-emerald-700' : 'bg-brand-50 text-brand-700')}>
            <meta.icon className="size-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className={cx('text-sm font-semibold', a.status === 'done' ? 'text-muted line-through' : 'text-ink')}>{a.title}</h3>
              {isOverdue ? <Badge tone="bad">Overdue</Badge> : null}
            </div>
            {a.details ? <p className="mt-1 text-sm text-ink-2">{a.details}</p> : null}
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              {a.dueDate && a.status === 'open' ? <span className={cx('flex items-center gap-1', isOverdue && 'text-rose-600 font-medium')}><CalendarDays className="size-3.5" /> {dayLabel(a.dueDate, tz)}</span> : null}
              {a.completedAt ? <span className="flex items-center gap-1"><CheckCircle2 className="size-3.5" /> Done {relative(a.completedAt)}</span> : null}
              <span>Set by {a.createdByName}</span>
            </div>
            {a.completionNote ? <p className="mt-2 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-900 border border-emerald-100">&ldquo;{a.completionNote}&rdquo;</p> : null}
          </div>
        </div>
        {a.status === 'done' ? (
          isTherapist ? <IconButton icon={RotateCcw} label="Reopen task" onClick={onReopen} /> : null
        ) : (
          isParent ? (
            <Button size="sm" onClick={onDone}>Mark done</Button>
          ) : (
            <div className="flex gap-1">
              <IconButton icon={Pencil} label="Edit task" onClick={onEdit} />
              <IconButton icon={Trash2} label="Delete task" onClick={onDelete} className="hover:bg-rose-50 hover:text-rose-700" />
            </div>
          )
        )}
      </div>
    </Card>
  );
}

function HomeworkInner() {
  const { user } = useAuth();
  const { child } = useChild();
  const toast = useToast();
  const confirm = useConfirm();
  const isParent = user?.role === 'parent';
  const isTherapist = user?.role === 'therapist';
  const { data, error, isLoading, mutate } = useChildApi<Assignment[]>('/assignments');
  const refresh = useRefreshChild(child?._id);
  
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [editing, setEditing] = useState<{ task: Assignment | null } | null>(null);
  const [completing, setCompleting] = useState<Assignment | null>(null);

  const tz = child?.timezone || 'UTC';
  const today = todayIn(tz);
  
  const openItems = useMemo(() => (data || []).filter((a) => a.status === 'open').sort((x, y) => {
    const ox = x.dueDate && x.dueDate < today ? 0 : 1, oy = y.dueDate && y.dueDate < today ? 0 : 1;
    if (ox !== oy) return ox - oy;
    if (x.dueDate && y.dueDate && x.dueDate !== y.dueDate) return x.dueDate.localeCompare(y.dueDate);
    if (!x.dueDate !== !y.dueDate) return x.dueDate ? -1 : 1;
    return Date.parse(y.createdAt) - Date.parse(x.createdAt);
  }), [data, today]);
  
  const doneItems = useMemo(() => (data || []).filter((a) => a.status === 'done').sort((x, y) => Date.parse(y.completedAt || y.createdAt) - Date.parse(x.completedAt || x.createdAt)), [data]);

  if (!child) return null;
  const overdue = openItems.filter((a) => a.dueDate && a.dueDate < today).length;

  async function reopen(a: Assignment) {
    try { await post(`/api/assignments/${a._id}/reopen`); await refresh(); toast('Moved back to open'); } catch (e) { toast(errorMessage(e), 'bad'); }
  }

  async function remove(a: Assignment) {
    const ok = await confirm({ title: 'Delete this task?', body: <>&quot;{a.title}&quot; will be removed for everyone.</>, confirmLabel: 'Delete task', danger: true });
    if (!ok) return;
    try { await del(`/api/assignments/${a._id}`); await refresh(); toast('Task deleted'); } catch (e) { toast(errorMessage(e), 'bad'); }
  }

  const list = tab === 'open' ? openItems : doneItems;
  return (
    <div>
      <PageHeader title="Home practice" eyebrow={child.name}
        subtitle={isParent ? `Small practice tasks from ${firstName(child.name)}'s therapist. Tick them off when you can; a note about how it went really helps.` : 'Short tasks for the family between sessions. You get a notification when one is done.'}
        actions={isTherapist ? <Button icon={Plus} onClick={() => setEditing({ task: null })}>New task</Button> : null} />

      {error ? <ErrorBox error={error} onRetry={() => mutate()} /> : null}
      {isLoading && !data ? <div className="flex flex-col gap-3"><Skeleton className="h-28" /><Skeleton className="h-28" /></div> : (
        <>
          {tab === 'open' && overdue ? (
            <p className="mb-4 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {overdue} task{overdue === 1 ? ' is' : 's are'} past the due date. No problem: pick one short one for today{isParent ? ', or let the therapist know if it is too hard right now' : ''}.
            </p>
          ) : null}
          
          <Tabs<'open' | 'done'> value={tab} onChange={setTab} tabs={[{ value: 'open', label: 'To do', count: openItems.length }, { value: 'done', label: 'Done', count: doneItems.length }]} />
          
          {list.length ? (
            <ul className="flex flex-col gap-3">
              {list.map((a) => (
                <TaskCard key={a._id} a={a} tz={child.timezone} today={today} isParent={isParent} isTherapist={isTherapist}
                  onDone={() => setCompleting(a)} onReopen={() => reopen(a)} onEdit={() => setEditing({ task: a })} onDelete={() => remove(a)} />
              ))}
            </ul>
          ) : tab === 'open' ? (
            <EmptyState icon={ClipboardCheck} title={isParent ? 'Nothing to practise right now' : 'No open tasks'}
              action={isTherapist ? <Button icon={Plus} onClick={() => setEditing({ task: null })}>Set a task</Button> : null}>
              {isParent ? 'When the therapist sets home practice it will appear here, and you will get a notification.' : 'Set one short, achievable task the family can practise this week.'}
            </EmptyState>
          ) : (
            <EmptyState icon={CheckCircle2} title="Nothing finished yet">Completed tasks and the notes that go with them will appear here.</EmptyState>
          )}
        </>
      )}

      {isTherapist ? <TaskModal open={!!editing} onClose={() => setEditing(null)} childId={child._id} task={editing?.task || null} today={today} refresh={refresh} /> : null}
      {isParent ? <CompleteModal task={completing} onClose={() => setCompleting(null)} refresh={refresh} childName={child.name} /> : null}
    </div>
  );
}

export default function HomeworkPage() {
  return <RequireChild><HomeworkInner /></RequireChild>;
}
