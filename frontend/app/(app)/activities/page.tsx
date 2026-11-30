'use client';

// Activities: child-matched ideas, a simple plan, and family feedback.
import { useMemo, useState } from 'react';
import { CalendarPlus, CheckCircle2, Clock, Heart, History, Puzzle, Trash2, Users } from 'lucide-react';
import { Badge, Button, Card, CardHeader, EmptyState, ErrorBox, PageHeader, Skeleton, cx } from '@/components/ui/core';
import { Field, Textarea } from '@/components/ui/form';
import { Modal, useConfirm, useToast } from '@/components/ui/overlay';
import { RequireChild } from '@/components/shell/app-shell';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { del, errorMessage, post } from '@/lib/api';
import { addDays, browserTimezone, dayLabel, firstName, relative, todayIn } from '@/lib/format';
import type { ActivitiesResponse, Activity } from '@/lib/types';

const whenLabel = (day: string, today: string, tz: string) => (
  day === today ? 'today' : day === addDays(today, 1) ? 'tomorrow' : dayLabel(day, tz)
);

const RATING_TONE: Record<string, 'good' | 'brand' | 'warn' | 'neutral' | 'info'> = {
  Completed: 'good', Enjoyed: 'good', 'Partly done': 'info', 'Too Difficult': 'warn', 'Not today': 'neutral'
};

type PlanProps = { onClose: () => void; childId: string; today: string; refresh: () => Promise<unknown> };

function PlanModalBody({ activity, onClose, childId, today, refresh }: PlanProps & { activity: Activity }) {
  const toast = useToast();
  const [date, setDate] = useState(today);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setSaving(true);
    setError('');
    try {
      await post(`/api/children/${childId}/activity-plan`, { activityId: activity._id, kind: 'planned', date });
      await refresh();
      toast('Activity added to the plan');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Plan ${activity.title}`} description="Choose a day for this activity."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={CalendarPlus} loading={saving} onClick={save}>Add to plan</Button></>}>
      <div className="flex flex-col gap-4">
        <div className="flex gap-2">
          <Button variant={date === today ? 'primary' : 'secondary'} onClick={() => setDate(today)}>Today</Button>
          <Button variant={date === addDays(today, 1) ? 'primary' : 'secondary'} onClick={() => setDate(addDays(today, 1))}>Tomorrow</Button>
        </div>
        {error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : null}
      </div>
    </Modal>
  );
}

function PlanModal(props: PlanProps & { activity: Activity | null }) {
  return props.activity ? <PlanModalBody key={props.activity._id} {...props} activity={props.activity} /> : null;
}

function FeedbackModalBody({ activity, ratings, onClose, childId, childName, refresh }: {
  activity: Activity; ratings: string[]; onClose: () => void; childId: string; childName: string; refresh: () => Promise<unknown>;
}) {
  const toast = useToast();
  const [rating, setRating] = useState(ratings[0] || 'Enjoyed');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function save() {
    setSaving(true);
    setError('');
    try {
      await post(`/api/children/${childId}/activity-feedback`, { activityId: activity._id, rating, notes: notes.trim() });
      await refresh();
      toast('Thanks for sharing how it went');
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="How did it go?" description={`${activity.title} with ${firstName(childName)}.`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={CheckCircle2} loading={saving} onClick={save}>Save feedback</Button></>}>
      <div className="flex flex-col gap-4">
        <Field label="Choose the closest match">
          <div className="flex flex-wrap gap-2">
            {ratings.map((item) => (
              <button key={item} type="button" aria-pressed={rating === item} onClick={() => setRating(item)}
                className={cx('rounded-full border px-3 py-2 text-sm font-medium', rating === item ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line text-ink-2 hover:bg-brand-50')}>
                {item}
              </button>
            ))}
          </div>
        </Field>
        <Field label="A note for next time" optional>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} maxLength={500} placeholder="What worked, or what would you change?" />
        </Field>
        {error ? <p role="alert" className="text-sm text-rose-700">{error}</p> : null}
      </div>
    </Modal>
  );
}

function FeedbackModal(props: {
  activity: Activity | null; ratings: string[]; onClose: () => void; childId: string; childName: string; refresh: () => Promise<unknown>;
}) {
  return props.activity ? <FeedbackModalBody key={props.activity._id} {...props} activity={props.activity} /> : null;
}

function ActivityCard({ a, childName, tz, isParent, busy, onFavorite, onPlan, onFeedback, onUnplan }: {
  a: Activity; childName: string; tz: string; isParent: boolean; busy: boolean;
  onFavorite: () => void; onPlan: () => void; onFeedback: () => void; onUnplan: () => void;
}) {
  return (
    <Card className="flex h-full flex-col gap-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-ink">{a.title}</h2>
            {a.category ? <Badge tone="brand">{a.category}</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-muted">{a.description || `A short activity for ${firstName(childName)}.`}</p>
        </div>
        {isParent ? (
          <button type="button" aria-label={a.favoriteId ? 'Remove favourite' : 'Add favourite'} aria-pressed={!!a.favoriteId}
            disabled={busy} onClick={onFavorite} className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 disabled:opacity-50">
            <Heart className="size-5" fill={a.favoriteId ? 'currentColor' : 'none'} aria-hidden />
          </button>
        ) : null}
      </div>

      <div>
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-ink-2">Fit for {firstName(childName)}</span><strong className="text-brand-700">{a.fit}%</strong>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-brand-100" role="progressbar" aria-label="Activity fit" aria-valuemin={0} aria-valuemax={100} aria-valuenow={a.fit}>
          <div className="h-full rounded-full bg-brand-600" style={{ width: `${a.fit}%` }} />
        </div>
      </div>

      {a.why.length ? <ul className="flex flex-wrap gap-1.5">{a.why.map((reason) => <li key={reason}><Badge tone="neutral">{reason}</Badge></li>)}</ul> : null}
      {a.minutes ? <p className="flex items-center gap-1.5 text-xs text-muted"><Clock className="size-3.5" aria-hidden />About {a.minutes} minutes</p> : null}
      {a.materials?.length ? <p className="text-xs text-muted">Materials: {a.materials.join(', ')}</p> : null}
      {a.steps?.length ? <ol className="list-inside list-decimal space-y-1 text-sm text-ink-2">{a.steps.slice(0, 3).map((step) => <li key={step}>{step}</li>)}</ol> : null}
      {a.lastRating ? <p className="text-xs text-muted">Last tried {a.lastAt ? relative(a.lastAt) : 'recently'}{a.lastNote ? ` · ${a.lastNote}` : ''} ({a.lastRating})</p> : null}
      {a.plannedDate ? <p className="text-xs font-medium text-brand-700">Planned for {whenLabel(a.plannedDate, todayIn(tz), tz)}</p> : null}

      {isParent ? (
        <div className="mt-auto flex flex-wrap gap-2 border-t border-line-soft pt-4">
          {a.plannedId ? <Button variant="secondary" icon={Trash2} disabled={busy} onClick={onUnplan}>Remove from plan</Button> : <Button variant="secondary" icon={CalendarPlus} disabled={busy} onClick={onPlan}>Plan it</Button>}
          <Button variant="soft" icon={CheckCircle2} disabled={busy} onClick={onFeedback}>How did it go?</Button>
        </div>
      ) : null}
    </Card>
  );
}

function ActivitiesInner() {
  const { user } = useAuth();
  const { child, childId } = useChild();
  const tz = child?.timezone || user?.timezone || browserTimezone();
  const today = todayIn(tz);
  const { data, error, isLoading, mutate } = useChildApi<ActivitiesResponse>('/activities');
  const toast = useToast();
  const confirm = useConfirm();
  const [filter, setFilter] = useState('all');
  const [planning, setPlanning] = useState<Activity | null>(null);
  const [rating, setRating] = useState<Activity | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const isParent = user?.role === 'parent';
  const refresh = () => mutate();

  const chips = useMemo(() => [
    { value: 'all', label: 'All activities' },
    { value: 'favorites', label: 'Favourites' },
    { value: 'planned', label: 'Planned' },
    ...(data?.categories || []).map((category) => ({ value: `category:${category}`, label: category }))
  ], [data?.categories]);

  const items = useMemo(() => (data?.items || []).filter((activity) => {
    if (filter === 'favorites') return !!activity.favoriteId;
    if (filter === 'planned') return !!activity.plannedId;
    if (filter.startsWith('category:')) return activity.category === filter.slice(9);
    return true;
  }), [data?.items, filter]);

  async function toggleFavorite(activity: Activity) {
    if (!childId || busy) return;
    setBusy(activity._id);
    try {
      const result = await post<{ favorite: boolean }>(`/api/children/${childId}/activity-plan`, { activityId: activity._id, kind: 'favorite' });
      await refresh();
      toast(result.favorite ? 'Added to favourites' : 'Removed from favourites');
    } catch (e) {
      toast(errorMessage(e), 'bad');
    } finally {
      setBusy(null);
    }
  }

  async function unplan(activity: Activity) {
    if (!childId || !activity.plannedId || busy) return;
    const ok = await confirm({ title: 'Remove from the plan?', body: `Remove "${activity.title}" from the upcoming plan?`, confirmLabel: 'Remove', danger: true });
    if (!ok) return;
    setBusy(activity._id);
    try {
      await del(`/api/children/${childId}/activity-plan/${activity.plannedId}`);
      await refresh();
      toast('Removed from the plan');
    } catch (e) {
      toast(errorMessage(e), 'bad');
    } finally {
      setBusy(null);
    }
  }

  if (isLoading) return <Skeleton className="h-96" />;
  if (error) return <ErrorBox error={error} onRetry={() => mutate()} />;
  if (!data || !child || !childId) return null;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Grow" title="Activities" subtitle="Calming and skill-building ideas, ranked for this child." />
      <div className="space-y-6">
        <Card>
          <CardHeader icon={CalendarPlus} title="Plan" subtitle="What's coming up" />
          {data.plan.length ? (
            <ul className="divide-y divide-line-soft">
              {data.plan.map((activity) => (
                <li key={activity.plannedId} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="min-w-0 flex-1"><p className="font-medium text-ink">{activity.title}</p><p className="text-xs text-muted">{activity.plannedDate ? whenLabel(activity.plannedDate, today, tz) : 'Date not set'}</p></div>
                  {isParent ? <Button size="sm" variant="ghost" icon={Trash2} disabled={busy === activity._id} onClick={() => unplan(activity)}>Remove</Button> : null}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">{isParent ? 'Nothing planned. Pick an activity below and plan it for today or tomorrow.' : 'The family has nothing planned at the moment.'}</p>}
        </Card>

        <div role="radiogroup" aria-label="Filter activities" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {chips.map((chip) => (
            <button key={chip.value} type="button" role="radio" aria-checked={filter === chip.value} onClick={() => setFilter(chip.value)}
              className={cx('inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors', filter === chip.value ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink-2 hover:border-brand-200 hover:bg-brand-50')}>
              {chip.value === 'favorites' ? <Heart className="size-3.5" aria-hidden /> : chip.value === 'planned' ? <CalendarPlus className="size-3.5" aria-hidden /> : null}{chip.label}
            </button>
          ))}
        </div>

        {items.length ? (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((activity) => (
              <ActivityCard key={activity._id} a={activity} childName={child.name} tz={tz} isParent={isParent} busy={busy === activity._id}
                onFavorite={() => toggleFavorite(activity)} onPlan={() => setPlanning(activity)} onFeedback={() => setRating(activity)} onUnplan={() => unplan(activity)} />
            ))}
          </div>
        ) : <EmptyState icon={filter === 'favorites' ? Heart : Puzzle} title={filter === 'favorites' ? 'No favourites yet' : 'No activities here'}>{filter === 'favorites' ? 'Tap the heart on an activity to keep it close at hand.' : 'Try another filter.'}</EmptyState>}

        <Card>
          <CardHeader icon={History} title="Recent feedback" subtitle={`${data.completedThisWeek} completed or enjoyed this week`} />
          {data.history.length ? (
            <ul className="divide-y divide-line-soft">
              {data.history.map((item) => (
                <li key={item._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                  <span className="font-medium text-ink">{item.title}</span><Badge tone={RATING_TONE[item.rating] || 'neutral'}>{item.rating}</Badge>
                  <span className="ml-auto text-xs text-muted">{relative(item.ts)}</span>
                  {item.notes ? <span className="basis-full text-xs text-ink-2">{item.notes}</span> : null}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-muted">{isParent ? 'After trying an activity, share how it went to help rank the ideas.' : 'No feedback from the family yet.'}</p>}
          {!isParent ? <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><Users className="size-3.5" aria-hidden />Activities are planned and rated by the family.</p> : null}
        </Card>
      </div>

      {isParent ? <PlanModal activity={planning} onClose={() => setPlanning(null)} childId={childId} today={today} refresh={refresh} /> : null}
      {isParent ? <FeedbackModal activity={rating} ratings={data.ratings} onClose={() => setRating(null)} childId={childId} childName={child.name} refresh={refresh} /> : null}
    </div>
  );
}

export default function ActivitiesPage() {
  return <RequireChild><ActivitiesInner /></RequireChild>;
}

