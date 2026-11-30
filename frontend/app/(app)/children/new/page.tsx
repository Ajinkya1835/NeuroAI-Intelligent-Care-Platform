'use client';
// Add a child (parents). The first screen a new parent sees after signing up.
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CalendarCheck, Lock, Moon, ShieldAlert, UserPlus, Users } from 'lucide-react';
import { Button, Card, PageHeader, Spinner } from '@/components/ui/core';
import { useToast } from '@/components/ui/overlay';
import { ChildFields, draftBody, emptyDraft, validateDraft, type ChildDraft, type DraftErrors } from '@/components/team/child-fields';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { errorMessage, post } from '@/lib/api';
import { browserTimezone, firstName } from '@/lib/format';
import type { ChildSummary } from '@/lib/types';

const NEXT_STEPS = [
  { icon: Users, title: 'Invite your therapist', text: 'From Notes & team, add them by the email they signed up with.' },
  { icon: CalendarCheck, title: 'Add a few routines', text: 'Predictable days help. Tick them off with one tap.' },
  { icon: Moon, title: 'Do a daily check-in', text: 'Sleep and mood take 20 seconds and make patterns reliable.' },
  { icon: ShieldAlert, title: 'Write a calm plan', text: 'The steps that help, ready under SOS for anyone caring for your child.' }
];

export default function NewChildPage() {
  const { user } = useAuth();
  const { children, refresh, setChildId } = useChild();
  const router = useRouter();
  const toast = useToast();
  const [draft, setDraft] = useState<ChildDraft>(() => emptyDraft(user?.timezone || browserTimezone()));
  const [errors, setErrors] = useState<DraftErrors>({});
  const [apiError, setApiError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validateDraft(draft);
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }

    setSaving(true); setApiError('');
    try {
      const c = await post<ChildSummary>('/api/children', draftBody(draft));
      setChildId(c._id);
      await refresh();
      toast(`${firstName(c.name)} added`);
      router.replace('/dashboard');
    } catch (err) {
      setApiError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      {children.length > 0 && (
        <Link href="/dashboard" className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
          <ArrowLeft className="size-4" /> Back to dashboard
        </Link>
      )}
      
      <PageHeader 
        eyebrow="Welcome to NeuroAI"
        title="Add your child"
        subtitle="NeuroAI keeps everything about your child in one calm place. You can fill this in over time."
      />

      <Card className="mt-6">
        <form onSubmit={submit} className="flex flex-col gap-6">
          {apiError && <div className="rounded-xl bg-rose-50 p-4 text-sm font-medium text-rose-800">{apiError}</div>}
          
          <ChildFields draft={draft} setDraft={setDraft} errors={errors} />

          <div className="flex items-center gap-3 pt-4 border-t border-line-soft">
            <Button type="submit" size="lg" icon={UserPlus} loading={saving} disabled={!draft.name} block>
              Add child
            </Button>
          </div>
        </form>
      </Card>

      <div className="mt-12">
        <h2 className="text-lg font-bold text-ink">What happens next?</h2>
        <ul className="mt-4 grid gap-4 sm:grid-cols-2">
          {NEXT_STEPS.map((s, i) => (
            <li key={i} className="flex items-start gap-3 rounded-2xl border border-line-soft bg-white p-4">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
                <s.icon className="size-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-ink">{s.title}</h3>
                <p className="mt-1 text-sm text-muted">{s.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
```
