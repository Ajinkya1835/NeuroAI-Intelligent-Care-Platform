'use client';
// Short summary + suggestions (rule-based, or AI when the parent has switched it on), and the
// AI consent card that says exactly what would be shared.
import { useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { ClipboardList, Lock, RefreshCw, ServerOff, ShieldCheck, Sparkles } from 'lucide-react';
import { Badge, Button, Card, CardHeader, ErrorBox, Skeleton, cx } from '@/components/ui/core';
import { Switch } from '@/components/ui/form';
import { useToast } from '@/components/ui/overlay';
import { errorMessage, post, put } from '@/lib/api';
import { firstName, relative } from '@/lib/format';
import type { AiSummary } from '@/lib/types';

export function SourceBadge({ source, answer = false }: { source: 'ai' | 'rules' | 'records' | 'help'; answer?: boolean }) {
  if (source === 'ai') return <Badge tone="lilac" icon={Sparkles}>{answer ? 'AI' : 'AI summary'}</Badge>;
  if (source === 'help') return <Badge tone="neutral">Help</Badge>;
  return <Badge tone="brand" icon={ClipboardList}>From your records</Badge>;
}

function WhatIsShared({ childName }: { childName: string }) {
  return (
    <div className="mt-4 rounded-xl bg-canvas p-4 text-sm text-ink-2">
      <p className="font-semibold text-ink">When AI is on</p>
      <ul className="mt-1.5 list-inside list-disc space-y-1">
        <li>Shared, without any name: age, interests, known triggers and calming strategies, episode counts and timing, what helped, average sleep and mood, routine completion, goal scores and the findings on this page.</li>
        <li><span className="font-semibold text-ink">Never shared:</span> {firstName(childName)}&apos;s name, notes, contacts, photos or worksheets.</li>
        <li>By default requests only go to AI providers that do not store or train on the data.</li>
        <li>Nothing is sent while AI is off, and it can be switched off at any time.</li>
      </ul>
    </div>
  );
}

export function SummarySection({ childId, childName, isParent, ai }: { childId: string; childName: string; isParent: boolean; ai: { available: boolean; enabled: boolean } }) {
  const toast = useToast();
  const { mutate: globalMutate } = useSWRConfig();
  const { data, error, isLoading, isValidating, mutate } = useSWR<AiSummary>(
    ['ai-summary', childId, ai.available && ai.enabled],
    () => post<AiSummary>(`/api/children/${childId}/insights/ai`, {}),
    { revalidateOnFocus: false, revalidateIfStale: false, keepPreviousData: true }
  );
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);

  async function refresh() {
    setRefreshing(true);
    try {
      const fresh = await post<AiSummary>(`/api/children/${childId}/insights/ai`, { refresh: true });
      await mutate(fresh, { revalidate: false });
    } catch (e) { toast(errorMessage(e), 'bad'); } finally { setRefreshing(false); }
  }

  async function setAi(enabled: boolean) {
    setSaving(true);
    try {
      await put(`/api/children/${childId}/ai`, { enabled });
      toast(enabled ? 'AI summaries switched on.' : 'AI switched off. Only rule-based insights will be used.');
      await globalMutate((k) => typeof k === 'string' && (k === '/api/children' || k.startsWith(`/api/children/${childId}`)));
    } catch (e) { toast(errorMessage(e), 'bad'); } finally { setSaving(false); }
  }

  const name = firstName(childName);
  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader icon={Sparkles} title="Summary" subtitle="The last 90 days in a few lines, with ideas to try"
          action={<Button variant="secondary" size="sm" icon={RefreshCw} loading={refreshing} onClick={refresh} disabled={!data}>Refresh</Button>} />
        {error && !data ? <ErrorBox error={error} onRetry={() => mutate()} /> : null}
        {isLoading && !data ? <div className="flex flex-col gap-3"><Skeleton className="h-5 w-40" /><Skeleton className="h-16" /><Skeleton className="h-24" /></div> : null}
        {data ? (
          <div aria-busy={isValidating || refreshing} className={cx('transition-opacity', (isValidating || refreshing) && 'opacity-60')}>
            <div className="flex flex-wrap items-center gap-2">
              <SourceBadge source={data.source} />
              <span className="text-xs text-muted">Updated {relative(data.generatedAt)}{data.cached ? ' (saved copy, no new data since)' : ''}</span>
            </div>
            <p className="mt-3 text-[15px] leading-relaxed text-ink">{data.summary}</p>
            {data.suggestions.length ? (
              <ol className="mt-4 flex flex-col gap-3">
                {data.suggestions.map((s, i) => (
                  <li key={`${s.title}-${i}`} className="flex gap-3 rounded-xl border border-line-soft p-4">
                    <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-700" aria-hidden>{i + 1}</span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">{s.title}</p>
                      {s.why ? <p className="mt-1 text-sm text-ink-2"><span className="font-medium text-ink">Why: </span>{s.why}</p> : null}
                      {s.how ? <p className="mt-1 text-sm text-brand-800"><span className="font-semibold">Try: </span>{s.how}</p> : null}
                    </div>
                  </li>
                ))}
              </ol>
            ) : <p className="mt-3 text-sm text-muted">No suggestions yet. They appear once there is enough data.</p>}
            <p className="mt-4 text-xs text-muted">Not medical advice. For safety concerns contact a professional.</p>
          </div>
        ) : null}
      </Card>

      <Card>
        <CardHeader icon={ShieldCheck} title="AI and privacy" subtitle={!ai.available ? 'Rule-based insights' : ai.enabled ? `AI is on for ${name}` : `AI is off for ${name}`} />
        {!ai.available ? (
          <p className="flex items-start gap-2.5 text-sm text-ink-2">
            <ServerOff className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
            AI is not set up on this server, so NeuroAI uses rule-based insights calculated from your records. Nothing is sent to an outside service.
          </p>
        ) : isParent ? (
          <>
            <Switch checked={ai.enabled} onChange={setAi} disabled={saving} label="Use AI for summaries and open questions"
              description={ai.enabled ? 'Summaries and open questions use an AI model. Common questions are still answered from your records.' : `Off: everything on this page is worked out from ${name}'s records, on this server.`} />
            <WhatIsShared childName={childName} />
          </>
        ) : (
          <>
            <p className="flex items-start gap-2.5 text-sm text-ink-2">
              <Lock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden />
              AI is {ai.enabled ? 'on' : 'off'} for {name}. Only the parent can change this setting.
            </p>
            <WhatIsShared childName={childName} />
          </>
        )}
      </Card>
    </div>
  );
}
