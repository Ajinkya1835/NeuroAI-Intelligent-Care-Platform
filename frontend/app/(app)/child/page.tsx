'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSWRConfig } from 'swr';
import { AlertTriangle, Ban, Download, Heart, Info, Lock, MapPin, Pencil, ShieldAlert, Sparkles, Trash2, Smile, type LucideIcon } from 'lucide-react';
import { Avatar, Badge, Button, Card, CardHeader, Chips, DefinitionList, EmptyState, ErrorBox, PageHeader, Skeleton, cx } from '@/components/ui/core';
import { Field, Input, Switch } from '@/components/ui/form';
import { Modal, useToast } from '@/components/ui/overlay';
import { RequireChild } from '@/components/shell/app-shell';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { del, errorMessage, put, download } from '@/lib/api';
import { fmtDate, firstName } from '@/lib/format';
import type { ChildDetail } from '@/lib/types';
import { EditProfile } from '@/components/team/child-fields';
import { CalmPlanEditor } from '@/components/team/calm-plan-editor';

function PlanList({ title, items, icon: Icon, tone }: {
  title: string; items: string[]; icon: LucideIcon; tone: 'warn' | 'good' | 'bad';
}) {
  if (!items.length) return null;
  const colors = {
    warn: 'bg-amber-50 text-amber-900',
    good: 'bg-emerald-50 text-emerald-900',
    bad: 'bg-rose-50 text-rose-900'
  };
  return (
    <section className={`rounded-xl p-3 ${colors[tone]}`}>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold"><Icon className="size-4" />{title}</h3>
      <ul className="list-inside list-disc space-y-1 text-sm">
        {items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
      </ul>
    </section>
  );
}

function DeleteChild({ child, onClose }: { child: ChildDetail; onClose: () => void }) {
  const { children, refresh, setChildId } = useChild();
  const router = useRouter();
  const toast = useToast();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const matches = typed.trim().toLowerCase() === child.name.trim().toLowerCase();
  
  async function remove() {
    setBusy(true); setError('');
    try {
      await del(`/api/children/${child._id}`, { confirmName: typed.trim() });
      const next = children.find((c) => c._id !== child._id);
      toast(`${child.name}'s records were deleted`);
      if (next) setChildId(next._id);
      await refresh();
      router.replace(next ? '/dashboard' : '/children/new');
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} size="sm" title={`Delete ${child.name}'s records?`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" icon={Trash2} loading={busy} disabled={!matches} onClick={remove}>Delete permanently</Button></>}>
      <div className="flex flex-col gap-4 text-sm text-ink-2">
        <p>This permanently deletes everything about {firstName(child.name)}: episodes, routines, check-ins, notes, goals, therapy sessions, worksheets and uploads. Therapists lose access. <strong className="text-ink">It cannot be undone.</strong></p>
        <p>Tip: download the data first from the section above.</p>
        <Field label={`Type "${child.name}" to confirm`} htmlFor="confirm-child-name" error={error || null}>
          <Input id="confirm-child-name" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </Field>
      </div>
    </Modal>
  );
}

function ChildInner() {
  const { child: active, refresh: refreshChildren } = useChild();
  const { data: child, error, isLoading, mutate } = useChildApi<ChildDetail>('');
  const { mutate: globalMutate } = useSWRConfig();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const loaded = !!child;

  // links such as SOS -> "/child#calm-plan" arrive before the data; scroll once it has rendered
  useEffect(() => {
    if (loaded && window.location.hash === '#calm-plan') document.getElementById('calm-plan')?.scrollIntoView({ block: 'start' });
  }, [loaded]);

  if (error) return <ErrorBox error={error} onRetry={() => mutate()} />;
  if ((isLoading && !child) || !child || !active) {
    return <div className="flex flex-col gap-4"><Skeleton className="h-24" /><Skeleton className="h-56" /><Skeleton className="h-56" /></div>;
  }
  
  const isParent = child.isOwner;
  const first = firstName(child.name);
  const plan = child.calmPlan || {};
  const hasPlan = !!((plan.steps || []).length || (plan.helps || []).length || (plan.warningSigns || []).length || (plan.avoid || []).length || plan.safePlace);
  
  const refreshAll = async () => {
    await globalMutate((k) => typeof k === 'string' && k.startsWith(`/api/children/${child._id}`));
    await refreshChildren();
  };

  async function toggleAi(enabled: boolean) {
    setAiBusy(true);
    try {
      await put(`/api/children/${child!._id}/ai`, { enabled });
      toast(enabled ? 'AI answers switched on' : 'AI answers switched off. Insights now use the built-in rules only.');
      await refreshAll();
    } catch (e) { toast(errorMessage(e), 'bad'); } finally { setAiBusy(false); }
  }

  async function exportData() {
    setExporting(true);
    try {
      await download(`/api/children/${child!._id}/export`, `neuroai-${child!.name.replace(/[^A-Za-z0-9]+/g, '-').toLowerCase()}.json`);
      toast('Download started');
    } catch (e) { toast(errorMessage(e), 'bad'); } finally { setExporting(false); }
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader eyebrow="Child profile" title={child.name}
        subtitle={isParent ? 'The care team sees this profile. Keep it short and practical.' : `Shared by ${child.team.parent?.name || 'the family'}. Only the parent can edit the profile; anyone on the team can update the calm plan.`}
        actions={isParent ? <Button icon={Pencil} onClick={() => setEditing(true)}>Edit profile</Button> : undefined} />

      <Card>
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <Avatar name={child.name} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-ink">{child.name}</h2>
              {child.age !== null ? <Badge tone="brand">{child.age} years</Badge> : null}
              {child.pronouns ? <Badge>{child.pronouns}</Badge> : null}
            </div>
            <div className="mt-4">
              <DefinitionList items={[
                { label: 'Date of birth', value: fmtDate(child.dob, 'UTC', { day: 'numeric', month: 'long', year: 'numeric' }) },
                { label: 'Timezone', value: child.timezone.replace(/_/g, ' ') },
                { label: 'Communication', value: child.communication },
                { label: 'Parent', value: child.team.parent?.name }
              ]} />
            </div>
          </div>
        </div>
        <div className="mt-6 grid gap-5 border-t border-line-soft pt-5 sm:grid-cols-2">
          <div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Enjoys</h3><Chips items={child.interests} /></div>
          <div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Dislikes</h3><Chips items={child.dislikes} /></div>
          <div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Known triggers</h3><Chips items={child.primaryTriggers} /></div>
          <div><h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Calming strategies</h3><Chips items={child.calmingStrategies} /></div>
        </div>
        {child.notes ? (
          <div className="mt-5 border-t border-line-soft pt-5">
            <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted">Notes for the care team</h3>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-2">{child.notes}</p>
          </div>
        ) : null}
      </Card>

      <Card id="calm-plan" className="scroll-mt-24">
        <CardHeader icon={ShieldAlert} title="Calm plan" subtitle={`Shown under SOS, so anyone caring for ${first} can follow it`}
          action={hasPlan ? <Button size="sm" variant="secondary" icon={Pencil} onClick={() => setPlanOpen(true)}>Edit</Button> : undefined} />
        {hasPlan ? (
          <div className="flex flex-col gap-4">
            {(plan.steps || []).length ? (
              <ol className="flex flex-col gap-2">
                {plan.steps!.map((s, i) => (
                  <li key={`${s}-${i}`} className="flex gap-3 rounded-xl border border-line-soft bg-canvas/60 p-3 text-sm font-medium text-ink">
                    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">{i + 1}</span>
                    <span className="pt-0.5">{s}</span>
                  </li>
                ))}
              </ol>
            ) : <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No steps yet. Add a few numbered steps so anyone can follow the plan.</p>}
            
            <div className="grid gap-3 md:grid-cols-3">
              <PlanList title="Early warning signs" items={plan.warningSigns || []} icon={AlertTriangle} tone="warn" />
              <PlanList title="What helps" items={plan.helps || []} icon={Heart} tone="good" />
              <PlanList title="Please avoid" items={plan.avoid || []} icon={Ban} tone="bad" />
            </div>

            {plan.safePlace ? <p className="flex items-center gap-2 rounded-xl bg-sun-soft p-3 text-sm text-amber-900"><MapPin className="size-4 shrink-0" aria-hidden />Safe place: <strong>{plan.safePlace}</strong></p> : null}
            {plan.notes ? <p className="text-sm text-ink-2">{plan.notes}</p> : null}
            {plan.updatedAt ? <p className="text-xs text-muted">Updated{plan.updatedBy ? ` by ${plan.updatedBy}` : ''}, {fmtDate(plan.updatedAt, child.timezone, { day: 'numeric', month: 'short', year: 'numeric' })}</p> : null}
          </div>
        ) : (
          <EmptyState icon={ShieldAlert} title="No calm plan yet" action={<Button icon={Pencil} onClick={() => setPlanOpen(true)}>Create the calm plan</Button>}>
            A calm plan puts the steps that help {first} in one place. It appears when anyone taps SOS.
          </EmptyState>
        )}
      </Card>

      {isParent ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader icon={Sparkles} title="AI answers" subtitle="Optional and off by default" />
            <Switch checked={child.aiEnabled} onChange={toggleAi} disabled={aiBusy || (!child.aiAvailable && !child.aiEnabled)}
              label={`Allow AI-written summaries and answers for ${first}`}
              description="When on, NeuroAI sends anonymous facts (age, interests, triggers, calming strategies, episode statistics, sleep and mood averages and goal scores) to an AI service to write summaries and answer open questions. The service is asked not to store or train on them." />
            <ul className="mt-4 flex flex-col gap-1.5 text-sm text-ink-2">
              <li className="flex items-start gap-2"><Lock className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />{first}&apos;s name, notes, contacts and uploaded photos are never sent.</li>
              <li className="flex items-start gap-2"><Info className="mt-0.5 size-4 shrink-0 text-brand-600" aria-hidden />When it is off, insights and answers are written from your records by simple rules, on our server.</li>
            </ul>
            {!child.aiAvailable ? <p className="mt-4 flex items-center gap-2 rounded-xl bg-canvas px-3 py-2.5 text-sm text-ink-2"><Badge>Not available</Badge>This server has no AI service set up, so the built-in rules are used.</p> : null}
          </Card>

          <Card>
            <CardHeader icon={Download} title="Your data" subtitle={`You control ${first}'s records`} />
            <p className="text-sm text-ink-2">Download everything recorded about {first} as a JSON file: profile, episodes, routines, check-ins, shared notes, goals, session summaries and home practice. Therapists&apos; private notes are not included.</p>
            <Button variant="secondary" icon={Download} loading={exporting} onClick={exportData} className="mt-4">Download all data (JSON)</Button>
            <div className="mt-6 rounded-2xl border border-rose-200 bg-rose-50/60 p-4">
              <h3 className="text-sm font-semibold text-rose-900">Danger zone</h3>
              <p className="mt-1 text-sm text-rose-900/80">Permanently delete {first}&apos;s records for everyone on the care team.</p>
              <Button variant="danger" size="sm" icon={Trash2} onClick={() => setDeleting(true)} className="mt-3">Delete this child</Button>
            </div>
          </Card>
        </div>
      ) : (
        <p className="flex items-center gap-2 text-sm text-muted"><Smile className="size-4" aria-hidden />Profile details are managed by the family.</p>
      )}

      {editing ? <EditProfile child={child} onClose={() => setEditing(false)} onSaved={() => { toast('Profile saved'); refreshAll(); }} /> : null}
      {planOpen ? (
        <CalmPlanEditor key={plan.updatedAt || 'new'} open={planOpen} onClose={() => setPlanOpen(false)} childId={child._id} childName={child.name} plan={plan}
          suggestions={child.calmingStrategies} onSaved={() => { toast('Calm plan saved. It now shows under SOS.'); refreshAll(); }} />
      ) : null}
      {deleting ? <DeleteChild child={child} onClose={() => setDeleting(false)} /> : null}
    </div>
  );
}

export default function ChildPage() {
  return <RequireChild><ChildInner /></RequireChild>;
}
