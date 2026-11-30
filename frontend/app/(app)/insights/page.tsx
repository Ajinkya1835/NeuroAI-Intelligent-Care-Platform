'use client';
import { useState } from 'react';
import { Sparkles, MessageCircleQuestion, AlertCircle } from 'lucide-react';
import { Card, ErrorBox, PageHeader, Skeleton, cx } from '@/components/ui/core';
import { RequireChild } from '@/components/shell/app-shell';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { firstName } from '@/lib/format';
import type { InsightsResponse, Finding } from '@/lib/types';
import { FindingGroups } from '@/components/understand/finding-groups';
import { SummarySection } from '@/components/understand/summary-section';
import { AssistantChat } from '@/components/understand/assistant-chat';

function InsightsInner() {
  const { child } = useChild();
  const [days, setDays] = useState(30);
  
  // Fetch the full insights payload (findings + stats + AI availability)
  const { data, error, isLoading, isValidating, mutate } = useChildApi<InsightsResponse>(`/insights?days=${days}`);

  if (!child) return null;
  const name = firstName(child.name);

  if (error && !data) return <ErrorBox error={error} onRetry={() => mutate()} />;

  const findings = data?.findings || [];
  const ai = data?.ai || { available: false, enabled: false };
  const isParent = child.access.isParent;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader 
        title="Insights" 
        eyebrow="Understand"
        subtitle={`What the records show about ${name}, with gentle ideas to try.`} 
      />

      {isLoading && !data ? (
        <div className="flex flex-col gap-6">
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : data ? (
        <div aria-busy={isValidating} className={cx('flex flex-col gap-8 transition-opacity', isValidating && 'opacity-60')}>
          
          {/* 1. Summary & AI Consent */}
          <SummarySection 
            childId={child._id} 
            childName={child.name} 
            isParent={isParent} 
            ai={ai} 
          />

          {/* 2. Rule-based Findings */}
          <section>
            <div className="mb-4 flex items-center gap-2">
              <Sparkles className="size-5 text-brand-600" />
              <h2 className="text-lg font-semibold text-ink">What we noticed</h2>
            </div>
            {findings.length === 0 ? (
              <Card className="flex items-start gap-3 p-5 text-sm text-ink-2">
                <AlertCircle className="mt-0.5 size-5 shrink-0 text-muted" />
                <p>Keep logging episodes, routines, and check-ins. We need a little more data to spot patterns and offer suggestions.</p>
              </Card>
            ) : (
              <FindingGroups findings={findings} />
            )}
          </section>

          {/* 3. Assistant Chat */}
          <section>
            <div className="mb-4 flex items-center gap-2">
              <MessageCircleQuestion className="size-5 text-brand-600" />
              <h2 className="text-lg font-semibold text-ink">Ask questions</h2>
            </div>
            <AssistantChat 
              childId={child._id} 
              childName={child.name} 
              aiEnabled={ai.enabled} 
            />
          </section>

        </div>
      ) : null}
    </div>
  );
}

export default function InsightsPage() {
  return <RequireChild><InsightsInner /></RequireChild>;
}
