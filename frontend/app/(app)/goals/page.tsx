'use client';
// Goals: set and reviewed by the therapist (score out of 100), with home worksheet practice in the
// same area shown alongside as supporting evidence. Milestones can be added by anyone on the team.
import { useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Award, BookOpen, ChevronDown, ChevronUp, Flag, Info, Pencil, Plus, Target, Trash2 } from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, IconButton, Meter, PageHeader, Pill, Skeleton, Stat, cx } from '@/components/ui/core';
import { Field, Input, NumberStepper, Textarea } from '@/components/ui/form';
import { Modal, useConfirm, useToast } from '@/components/ui/overlay';
import { LineChart } from '@/components/charts';
import { RequireChild } from '@/components/shell/app-shell';
import { OTHER_AREAS, WORKSHEET_AREAS, useRefreshChild } from '@/components/grow/shared';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { del, errorMessage, patch, post } from '@/lib/api';
import { firstName, fmtDate, relative, todayIn } from '@/lib/format';
import type { Goal, Milestone } from '@/lib/types';

type Refresh = () => Promise<unknown>;

const STATUS: Record<Goal['status'], { label: string; tone: 'good' | 'brand' | 'neutral' }> = {
  achieved: { label: 'Reached', tone: 'good' },
  active: { label: 'In progress', tone: 'brand' },
  archived: { label: 'Archived', tone: 'neutral' }
};

// Modals mount their form only while open, so every opening starts from fresh state.
type GoalModalProps = { open: boolean; onClose: () => void; childId: string; goal: Goal | null; areas: string[]; refresh: Refresh };
function GoalModal(props: GoalModalProps) {
  return props.open ? <GoalModalBody {...props} /> : null;
}

// ---------- new / edit goal (therapist) ----------
function GoalModalBody({ onClose, childId, goal, areas, refresh }: GoalModalProps) {
  const toast = useToast();
  const [area, setArea] = useState(goal?.area || '');
  const [title, setTitle] = useState(goal?.title || '');
  const [description, setDescription] = useState(goal?.description || '');
  const [target, setTarget] = useState<number | null>(goal?.targetScore ?? 80);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const valid = area.trim().length >= 1 && title.trim().length >= 3 && target !== null && target >= 1 && target <= 100;

  async function save() {
    if (!valid) return;
    setSaving(true); setError('');
    try {
      const body = { area: area.trim(), title: title.trim(), description: description.trim(), targetScore: Math.round(target as number) };
      if (goal) await patch(`/api/goals/${goal._id}`, body);
      else await post(`/api/children/${childId}/goals`, body);
      await refresh();
      toast(goal ? 'Goal updated' : 'Goal added. The family can see it now.');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={goal ? 'Edit goal' : 'New goal'} description="Small, observable goals are easiest to review and celebrate."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Target} loading={saving} disabled={!valid} onClick={save}>{goal ? 'Save goal' : 'Add goal'}</Button></>}>
      <div className="flex flex-col gap-4">
        <Field label="Area" htmlFor="goal-area" hint="Use a worksheet area (for example Shapes or Sequencing) to see home practice next to this goal.">
          <Input id="goal-area" list="goal-area-options" value={area} onChange={(e) => setArea(e.target.value)} maxLength={80}
            placeholder="e.g. Functional Communication" />
          <datalist id="goal-area-options">{areas.map((a) => <option key={a} value={a} />)}</datalist>
        </Field>
        <Field label="Goal" htmlFor="goal-title" hint="What will you see when it is reached?">
          <Input id="goal-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="e.g. Ask for a break using a picture card" />
        </Field>
        <Field label="Details" htmlFor="goal-desc" optional>
          <Textarea id="goal-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} placeholder="How it will be practised and measured" />
        </Field>
        <Field label="Target score (out of 100)" hint="The goal counts as reached when a review meets this score.">
          <NumberStepper value={target} onChange={setTarget} min={1} max={100} step={5} label="Target score" />
        </Field>
        {error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p> : null}
      </div>
    </Modal>
  );
}

// ---------- add review (therapist) ----------
function ReviewModal({ onClose, goal, refresh }: { onClose: () => void; goal: Goal | null; refresh: Refresh }) {
  return goal ? <ReviewModalBody onClose={onClose} goal={goal} refresh={refresh} /> : null;
}

function ReviewModalBody({ onClose, goal, refresh }: { onClose: () => void; goal: Goal; refresh: Refresh }) {
  const toast = useToast();
  const [score, setScore] = useState(goal.currentScore ?? 50);
  const [obs, setObs] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const reaches = score >= goal.targetScore;

  async function save() {
    setSaving(true); setError('');
    try {
      const res = await post<Goal>(`/api/goals/${goal._id}/reviews`, { score, obs: obs.trim() });
      await refresh();
      toast(res.status === 'achieved' && goal.status !== 'achieved' ? 'Goal reached! A milestone was added for the family.' : 'Review saved');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Add a progress review" description={goal.title}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={BookOpen} loading={saving} onClick={save}>Save
review</Button></>}>
      <div className="flex flex-col gap-5">
        <Field label="Score today (0-100)" htmlFor="review-score" hint={`Target ${goal.targetScore}. Last review: ${goal.currentScore === null
? 'none yet' : goal.currentScore}.`}>
          <div className="flex items-center gap-4">
            <input id="review-score" type="range" min={0} max={100} step={1} value={score} onChange={(e) => setScore(Number(e.target.value))}
              className="h-2 flex-1 cursor-pointer accent-brand-600" aria-valuetext={`${score} out of 100`} />
            <Input type="number" inputMode="numeric" min={0} max={100} value={score} aria-label="Score"
              onChange={(e) => setScore(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} className="w-20 text-center tnum" />
          </div>
        </Field>
        <Meter value={score} target={goal.targetScore} label="Score compared with the target" tone={reaches ? 'good' : 'brand'} />
        {reaches && goal.status !== 'achieved' ? <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900"><Award className="size-4 shrink-0" />This meets the target: the goal will be marked as reached and a milestone added.</p>
        : null}
        <Field label="What did you observe?" htmlFor="review-obs" optional>
          <Textarea id="review-obs" value={obs} onChange={(e) => setObs(e.target.value)} maxLength={500} placeholder="e.g. Used the break card twice without a prompt" />
        </Field>
        {error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p> : null}
      </div>
    </Modal>
  );
}

// ---------- add milestone (everyone) ----------
type MilestoneModalProps = { open: boolean; onClose: () => void; childId: string; childName: string; today: string; refresh: Refresh };
function MilestoneModal(props: MilestoneModalProps) {
  return props.open ? <MilestoneModalBody {...props} /> : null;
}

function MilestoneModalBody({ onClose, childId, childName, today, refresh }: MilestoneModalProps) {
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const valid = title.trim().length >= 2 && (!date || date <= today);

  async function save() {
    if (!valid) return;
    setSaving(true); setError('');
    try {
      await post(`/api/children/${childId}/milestones`, { title: title.trim(), ...(date ? { date } : {}) });
      await refresh();
      toast('Milestone added. Lovely!');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} size="sm" title="Add a milestone" description={`Big or small, every step forward for ${firstName(childName)} counts.`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Award} loading={saving} disabled={!valid} onClick=
{save}>Add milestone</Button></>}>
      <div className="flex flex-col gap-4">
        <Field label="What happened?" htmlFor="ms-title">
          <Input id="ms-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="e.g. Tried a new food without fuss" />
        </Field>
        <Field label="When?" htmlFor="ms-date">
          <Input id="ms-date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </Field>
        {error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p> : null}
      </div>
    </Modal>
  );
}

// ---------- one goal ----------
function GoalCard({ goal, tz, isTherapist, onReview, onEdit, onArchive, onDelete }: {
  goal: Goal; tz: string; isTherapist: boolean; onReview: () => void; onEdit: () => void; onArchive: () => void; onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const s = STATUS[goal.status];
  const reviewed = goal.currentScore !== null;
  const panelId = `goal-history-${goal._id}`;
  return (
    <Card as="article" className={cx(goal.status === 'archived' && 'opacity-80')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <Badge tone={s.tone} icon={goal.status === 'achieved' ? Award : goal.status === 'archived' ? Archive : Target}>{s.label}</Badge>
            <Pill>{goal.area}</Pill>
          </div>
          <h3 className="text-base font-semibold leading-snug text-ink">{goal.title}</h3>
          {goal.description ? <p className="mt-1 text-sm text-ink-2">{goal.description}</p> : null}
        </div>
        {isTherapist ? (
          <div className="flex items-center gap-1">
            {goal.status !== 'archived' ? <Button size="sm" icon={BookOpen} onClick={onReview}>Add review</Button> : null}
            <IconButton icon={Pencil} label={`Edit goal: ${goal.title}`} onClick={onEdit} />
            <IconButton icon={goal.status === 'archived' ? ArchiveRestore : Archive} label={goal.status === 'archived' ? `Restore goal: ${goal.title}` : `Archive goal: ${goal.title}`} onClick={onArchive} />
            <IconButton icon={Trash2} label={`Delete goal: ${goal.title}`} onClick={onDelete} className="hover:bg-rose-50 hover:text-rose-700"
            />
          </div>
        ) : null}
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
          <span className="font-medium text-ink-2">Therapist review</span>
          {reviewed
            ? <span className="font-semibold text-ink tnum">{goal.currentScore} <span className="font-normal text-muted">/ {goal.targetScore}
target</span></span>
            : <span className="text-muted">Not reviewed yet <span className="tnum">(target {goal.targetScore})</span></span>}
        </div>
        <Meter value={goal.currentScore} target={goal.targetScore} label={`Latest review for ${goal.title}`} tone={goal.status === 'achieved'
? 'good' : 'brand'} />
        <p className="mt-1.5 text-xs text-muted">
          {goal.lastReviewAt ? `Last reviewed ${relative(goal.lastReviewAt)} (${fmtDate(goal.lastReviewAt, tz, { day: 'numeric', month:
'short', year: 'numeric' })})` : 'Reviews are added by the therapist, usually after a session.'}
        </p>
      </div>

      <div className="mt-3 flex items-start gap-2.5 rounded-xl bg-sun-soft/70 px-3 py-2.5 text-sm">
        <Flag className="mt-0.5 size-4 shrink-0 text-amber-800" aria-hidden />
        <p className="text-amber-950">
          <span className="font-semibold">Home practice</span>{' '}
          {goal.practice.sessions
            ? <>in {goal.area}: average <span className="font-semibold tnum">{goal.practice.avgPercent}%</span> over the last {Math.min(5,
goal.practice.sessions)} worksheet{Math.min(5, goal.practice.sessions) === 1 ? '' : 's'}{goal.practice.lastAt ? `, latest ${relative(goal.practice.lastAt)}` : ''}.</>
            : <>No worksheets in this area yet.</>}
          <span className="block text-xs text-amber-900/80">Practice scores show effort at home; only therapist reviews move the goal.</span>
        </p>
      </div>

      {goal.history.length ? (
        <div className="mt-3">
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={panelId}
            className="inline-flex items-center gap-1.5 rounded-lg px-1 py-1 text-sm font-semibold text-brand-700 hover:underline">
            {open ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
            Review history ({goal.reviews})
          </button>
          {open ? (
            <div id={panelId} className="mt-2 flex flex-col gap-3">
              {goal.history.length > 1 ? (
                <LineChart height={150} yMax={100} yMin={0}
                  data={goal.history.map((h) => ({ label: fmtDate(h.ts, tz), value: h.score, title: fmtDate(h.ts, tz, { weekday: 'short', day:
'numeric', month: 'short', year: 'numeric' }) }))} />
              ) : null}
              <ol className="flex flex-col divide-y divide-line-soft rounded-xl border border-line-soft" aria-label="Reviews, newest first">
                {[...goal.history].reverse().map((h, i) => (
                  <li key={`${h.ts}-${i}`} className="flex items-start gap-3 px-3 py-2.5 text-sm">
                    <span className="w-24 shrink-0 text-xs text-muted">{fmtDate(h.ts, tz, { day: 'numeric', month: 'short', year: 'numeric'
})}</span>
                    <span className="w-12 shrink-0 font-semibold text-ink tnum">{h.score}</span>
                    <span className="flex-1 text-ink-2">{h.obs || <span className="text-muted">No note</span>}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

function GoalsInner() {
  const { user } = useAuth();
  const { child } = useChild();
  const isTherapist = user?.role === 'therapist';
  const isParent = user?.role === 'parent';
  const goalsQ = useChildApi<Goal[]>('/goals');
  const msQ = useChildApi<Milestone[]>('/milestones');
  const refresh = useRefreshChild(child?._id);
  const toast = useToast();
  const confirm = useConfirm();
  const [goalModal, setGoalModal] = useState<{ goal: Goal | null } | null>(null);
  const [reviewing, setReviewing] = useState<Goal | null>(null);
  const [msOpen, setMsOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const goals = useMemo(() => goalsQ.data || [], [goalsQ.data]);
  const live = goals.filter((g) => g.status !== 'archived');
  const archived = goals.filter((g) => g.status === 'archived');
  const areas = useMemo(() => [...new Set([...goals.map((g) => g.area).filter(Boolean), ...WORKSHEET_AREAS, ...OTHER_AREAS])], [goals]);
  const lastReview = goals.map((g) => g.lastReviewAt).filter((d): d is string => !!d).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ||
null;

  if (!child) return null;
  const tz = child.timezone;
  const today = todayIn(tz);

  async function archiveToggle(g: Goal) {
    try {
      await patch(`/api/goals/${g._id}`, { status: g.status === 'archived' ? 'active' : 'archived' });
      await refresh();
      toast(g.status === 'archived' ? 'Goal restored' : 'Goal archived. Its history is kept.');
    } catch (e) { toast(errorMessage(e), 'bad'); }
  }
  async function remove(g: Goal) {
    const ok = await confirm({ title: 'Delete this goal?', body: <>&quot;{g.title}&quot; and its {g.reviews} therapist review{g.reviews === 1 ? '' :
's'} will be deleted. Home worksheet practice is kept. Archive it instead if you may want the history later.</>, confirmLabel: 'Delete goal', danger: true });
    if (!ok) return;
    try { await del(`/api/goals/${g._id}`); await refresh(); toast('Goal deleted'); } catch (e) { toast(errorMessage(e), 'bad'); }
  }
  async function removeMilestone(m: Milestone) {
    const ok = await confirm({ title: 'Remove this milestone?', body: <>&quot;{m.title}&quot; will be removed from the timeline.</>, confirmLabel:
'Remove', danger: true });
    if (!ok) return;
    try { await del(`/api/milestones/${m._id}`); await refresh(); toast('Milestone removed'); } catch (e) { toast(errorMessage(e), 'bad'); }
  }
  const canRemove = (m: Milestone) => isParent || !m.createdBy || m.createdBy === user?.id;

  return (
    <div>
      <PageHeader title="Goals and milestones" eyebrow={child.name}
        subtitle={isTherapist ? 'Set clear goals, review them after sessions, and celebrate milestones with the family.' : `The goals ${firstName(child.name)}'s therapist is working on, and the milestones you have celebrated together.`}
        actions={isTherapist ? <Button icon={Plus} onClick={() => setGoalModal({ goal: null })}>New goal</Button> : null} />

      {isParent ? (
        <div className="mb-6 flex items-start gap-3 rounded-2xl border border-brand-100 bg-brand-50/70 p-4 text-sm text-brand-900">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p><span className="font-semibold">How goals work.</span> The therapist sets each goal and reviews it after sessions with a score
out of 100. When a review meets the target, the goal is marked as reached. Worksheets you do at home appear next to the goal as
practice: they show your effort but do not change the score.</p>
        </div>
      ) : null}

      {goalsQ.error ? <ErrorBox error={goalsQ.error} onRetry={() => goalsQ.mutate()} /> : null}

      {goalsQ.isLoading && !goalsQ.data ? (
        <div className="grid gap-4"><Skeleton className="h-24" /><Skeleton className="h-48" /><Skeleton className="h-48" /></div>
      ) : (
        <>
          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Goals in progress" value={live.filter((g) => g.status === 'active').length} icon={Target} />
            <Stat label="Goals reached" value={live.filter((g) => g.status === 'achieved').length} icon={Award} tone="sun" hint={live.length ?
`of ${live.length} goals` : undefined} />
            <Stat label="Last review" value={lastReview ? fmtDate(lastReview, tz) : '-'} icon={BookOpen} tone="lilac" hint={lastReview ?
relative(lastReview) : 'no reviews yet'} />
          </div>

          {live.length ? (
            <div className="flex flex-col gap-4">
              {live.map((g) => (
                <GoalCard key={g._id} goal={g} tz={tz} isTherapist={isTherapist}
                  onReview={() => setReviewing(g)} onEdit={() => setGoalModal({ goal: g })} onArchive={() => archiveToggle(g)} onDelete={() =>
remove(g)} />
              ))}
            </div>
          ) : (
            <EmptyState icon={Target} title="No goals yet"
              action={isTherapist ? <Button icon={Plus} onClick={() => setGoalModal({ goal: null })}>Add the first goal</Button> : null}>
              {isTherapist ? 'Start with one or two small, observable goals the family can practise at home.' : `${firstName(child.name)}'s therapist will add goals here. You will get a notification when they do.`}
            </EmptyState>
          )}

          {archived.length ? (
            <div className="mt-6">
              <button type="button" onClick={() => setShowArchived((v) => !v)} aria-expanded={showArchived}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink">
                {showArchived ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}Archived goals
({archived.length})
              </button>
              {showArchived ? (
                <div className="mt-3 flex flex-col gap-4">
                  {archived.map((g) => (
                    <GoalCard key={g._id} goal={g} tz={tz} isTherapist={isTherapist}
                      onReview={() => setReviewing(g)} onEdit={() => setGoalModal({ goal: g })} onArchive={() => archiveToggle(g)} onDelete=
{() => remove(g)} />
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}

      <Card className="mt-8">
        <CardHeader icon={Award} title="Milestones" subtitle="Moments worth remembering" action={<Button size="sm" variant="secondary" icon=
{Plus} onClick={() => setMsOpen(true)}>Add milestone</Button>} />
        {msQ.error ? <ErrorBox error={msQ.error} onRetry={() => msQ.mutate()} /> : null}
        {msQ.isLoading && !msQ.data ? <Skeleton className="h-24" /> : (msQ.data || []).length ? (
          <ol className="flex flex-col gap-2">
            {(msQ.data || []).map((m) => (
              <li key={m._id} className="flex items-center gap-3 rounded-xl border border-line-soft px-3 py-2.5">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-sun-soft text-amber-800"><Award
className="size-4" aria-hidden /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-ink">{m.title}</span>
                  <span className="block text-xs text-muted">{fmtDate(m.ts, tz, { weekday: 'short', day: 'numeric', month: 'short', year:
'numeric' })}</span>
                </span>
                {canRemove(m) ? <IconButton icon={Trash2} label={`Remove milestone: ${m.title}`} onClick={() => removeMilestone(m)}
                  className="hover:bg-rose-50 hover:text-rose-700" /> : null}
              </li>
            ))}
          </ol>
        ) : <p className="text-sm text-muted">No milestones yet. Add the first one when something goes well, however small.</p>}
      </Card>

      {isTherapist ? <GoalModal open={!!goalModal} onClose={() => setGoalModal(null)} childId={child._id} goal={goalModal?.goal || null}
        areas={areas} refresh={refresh} /> : null}
      {isTherapist ? <ReviewModal onClose={() => setReviewing(null)} goal={reviewing} refresh={refresh} /> : null}
      <MilestoneModal open={msOpen} onClose={() => setMsOpen(false)} childId={child._id} childName={child.name} today={today} refresh=
{refresh} />
    </div>
  );
}

export default function GoalsPage() {
  return <RequireChild><GoalsInner /></RequireChild>;
}
