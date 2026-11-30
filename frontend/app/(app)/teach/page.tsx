'use client';
// Teach: printable home worksheets. Each task is marked 2 = on their own, 1 = with help,
// 0 = not yet. 80% or more is "mastered". Parents record attempts, therapists follow progress.
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, BookOpen, CheckCircle2, ChevronDown, ChevronUp, Info, Pencil, Printer, Sparkles, Star, TrendingUp, TrendingDown } from 'lucide-react';
import { Badge, Button, ButtonLink, Card, CardHeader, EmptyState, ErrorBox, Meter, PageHeader, Pill, Skeleton, Stat, cx } from '@/components/ui/core';
import { RequireChild } from '@/components/shell/app-shell';
import { useAuth } from '@/lib/auth';
import { useChild } from '@/lib/child';
import { useChildApi } from '@/lib/hooks';
import { download, errorMessage, openFile } from '@/lib/api';
import { firstName, relative } from '@/lib/format';
import type { TeachOverview, TeachModule, TeachModuleProgress, Worksheet, WorksheetStats } from '@/lib/types';
import { AttemptModal, LEVELS, SubmissionRow, WorksheetHistory } from '@/components/grow/teach';
import { stripMd, useRefreshChild } from '@/components/grow/shared';

type ModuleDetail = { module: TeachModule & { howTo?: string; outcomes?: string[] }; progress: TeachModuleProgress };

function statusBadge(stats?: WorksheetStats) {
  if (!stats) return <Badge tone="neutral">Not started</Badge>;
  if (stats.status === 'mastered') return <Badge tone="good" icon={Star}>Mastered, best {stats.best}%</Badge>;
  return <Badge tone="brand">Practising, best {stats.best}%</Badge>;
}

function ageFitText(fit: 'in' | 'below' | 'above', ages?: [number, number]) {
  if (!ages) return null;
  if (fit === 'in') return <Badge tone="good">Good fit for age</Badge>;
  if (fit === 'below') return <Badge tone="warn">A little below age {ages[0]}</Badge>;
  return <Badge tone="brand">A little above age {ages[1]}</Badge>;
}

function TeachInner() {
  const { child } = useChild();
  const search = useSearchParams();
  const { user } = useAuth();
  const isParent = user?.role === 'parent';
  const isTherapist = user?.role === 'therapist';
  const slug = search.get('module');
  const refresh = useRefreshChild(child?._id);
  
  const [recording, setRecording] = useState<{ module: TeachModule; worksheet: Worksheet } | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<string | null>(null);

  const { data: overview, error: overviewError, isLoading: overviewLoading, mutate: mutateOverview } = useChildApi<TeachOverview>('/teaching');
  const { data: detail, error: detailError, isLoading: detailLoading, mutate: mutateDetail } = useChildApi<ModuleDetail>(`/teaching/${slug}`);

  if (!child) return null;
  const tz = child.timezone;
  const name = firstName(child.name);

  if (slug) {
    if (detailError) return <ErrorBox error={detailError} onRetry={() => mutateDetail()} />;
    if (detailLoading || !detail) return <div className="flex flex-col gap-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-32" /><Skeleton className="h-64" /></div>;

    const { module: mod, progress } = detail;
    return (
      <div className="flex flex-col gap-6">
        <ButtonLink href="/teach" variant="ghost" icon={ArrowLeft} className="w-fit">All modules</ButtonLink>
        
        <PageHeader 
          eyebrow={mod.area || 'Module'} 
          title={mod.title} 
          subtitle={mod.summary}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {ageFitText((mod as any).ageFit, mod.ages)}
              <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
            </div>
          } 
        />

        {mod.howTo ? (
          <Card className="bg-brand-50/50 border-brand-100">
            <CardHeader icon={Info} title="How to use these sheets" />
            <p className="text-sm text-ink-2">{stripMd(mod.howTo)}</p>
          </Card>
        ) : null}

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="flex flex-col gap-6 lg:col-span-2">
            {mod.chapters.map((chapter) => (
              <Card key={chapter.id}>
                <CardHeader title={chapter.title} subtitle={chapter.summary} />
                <div className="flex flex-col gap-4">
                  {chapter.worksheets.map((ws) => {
                    const stats = progress.results[ws.id];
                    const isHistoryOpen = expandedHistory === ws.id;
                    return (
                      <div key={ws.id} className="rounded-xl border border-line-soft p-4">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <h4 className="text-base font-semibold text-ink flex items-center gap-2">
                              {ws.title} {statusBadge(stats)}
                            </h4>
                            <p className="mt-1 text-sm text-ink-2">{ws.goal}</p>
                          </div>
                          {isParent ? (
                            <Button size="sm" icon={Pencil} onClick={() => setRecording({ module: mod, worksheet: ws })}>Record attempt</Button>
                          ) : null}
                        </div>
                        
                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
                          <span>{ws.items.length} tasks</span>
                          {ws.minutes ? <span>{ws.minutes} min</span> : null}
                          {ws.skills?.length ? <span className="flex gap-1">{ws.skills.map((s) => <Pill key={s}>{s}</Pill>)}</span> : null}
                        </div>

                        <div className="mt-4 border-t border-line-soft pt-3">
                          <button onClick={() => setExpandedHistory(isHistoryOpen ? null : ws.id)} className="flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
                            {isHistoryOpen ? <ChevronUp className="size-3" /> : <ChevronDown className="size-3" />} 
                            {stats?.attempts ? `${stats.attempts} attempt${stats.attempts === 1 ? '' : 's'}` : 'No attempts yet'}
                          </button>
                          {isHistoryOpen ? (
                            <div className="mt-3">
                              <WorksheetHistory childId={child._id} moduleSlug={mod.slug} worksheetId={ws.id} tz={tz} canDelete={isParent || isTherapist} refresh={refresh} />
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ))}
          </div>

          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader icon={Sparkles} title="Module progress" />
              <div className="flex items-center gap-3">
                <Meter value={progress.percent} label="Progress" />
                <span className="text-sm font-semibold text-ink tnum">{progress.percent}%</span>
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-muted">Done</dt><dd className="font-semibold text-ink">{progress.worksheetsDone}/{progress.worksheetsTotal}</dd></div>
                <div><dt className="text-muted">Mastered</dt><dd className="font-semibold text-ink">{progress.mastered}</dd></div>
              </dl>
            </Card>
          </div>
        </div>

        {recording ? (
          <AttemptModal open={!!recording} onClose={() => setRecording(null)} moduleSlug={recording.module.slug} worksheet={recording.worksheet} childId={child._id} childName={child.name} timezone={tz} refresh={async () => { await refresh(); await mutateDetail(); }} />
        ) : null}
      </div>
    );
  }

  // Overview Screen
  if (overviewError) return <ErrorBox error={overviewError} onRetry={() => mutateOverview()} />;
  if (overviewLoading || !overview) return <div className="flex flex-col gap-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-32" /><Skeleton className="h-64" /></div>;

  const { stats, modules, recommendations, insights } = overview;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader 
        eyebrow="Grow" 
        title="Teach" 
        subtitle={`Printable home worksheets and activity ideas to practise with ${name}.`} 
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Worksheets done" value={`${stats.worksheetsDone}/${stats.worksheetsTotal}`} icon={BookOpen} />
        <Stat label="Mastered" value={stats.mastered} icon={Star} tone="sun" />
        <Stat label="Average score" value={stats.avgPercent ? `${stats.avgPercent}%` : '-'} icon={CheckCircle2} tone="good" />
        <Stat label="Current streak" value={`${stats.streak} days`} icon={Sparkles} tone="peach" />
      </div>

      {insights.length ? (
        <div className="flex flex-col gap-2">
          {insights.map((insight, i) => (
            <div key={i} className={cx('flex items-start gap-3 rounded-xl p-3 text-sm', insight.tone === 'good' ? 'bg-emerald-50 text-emerald-900' : insight.tone === 'watch' ? 'bg-amber-50 text-amber-900' : 'bg-brand-50 text-brand-900')}>
              {insight.tone === 'good' ? <TrendingUp className="mt-0.5 size-4 shrink-0" /> : insight.tone === 'watch' ? <TrendingDown className="mt-0.5 size-4 shrink-0" /> : <Info className="mt-0.5 size-4 shrink-0" />}
              <p>{insight.text}</p>
            </div>
          ))}
        </div>
      ) : null}

      {recommendations.length ? (
        <Card className="border-brand-200 bg-brand-50/30">
          <CardHeader icon={Sparkles} title="Recommended next" subtitle="Based on skills that are ready to practise" />
          <ul className="flex flex-col gap-3">
            {recommendations.map((r) => (
              <li key={r.worksheetId} className="flex items-start justify-between gap-4 rounded-xl border border-line bg-white p-3">
                <div>
                  <p className="text-sm font-semibold text-ink">{r.title}</p>
                  <p className="text-xs text-muted mt-0.5">{r.reason}</p>
                </div>
                <ButtonLink href={`/teach?module=${r.moduleSlug}`} size="sm" variant="secondary">Go</ButtonLink>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <section aria-labelledby="modules-title">
        <h2 id="modules-title" className="mb-3 text-base font-semibold text-ink">All modules</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {modules.map((m) => (
            <Card key={m.slug} className="flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-base font-semibold text-ink">{m.title}</h3>
                {ageFitText(m.ageFit, m.ages)}
              </div>
              {m.summary ? <p className="mt-1 text-sm text-ink-2 line-clamp-2">{m.summary}</p> : null}
              <div className="mt-3 flex items-center gap-2">
                <Badge tone={m.status === 'completed' ? 'good' : m.status === 'in_progress' ? 'brand' : 'neutral'}>
                  {m.status === 'not_started' ? 'Not started' : m.status === 'in_progress' ? 'In progress' : 'Completed'}
                </Badge>
                {m.mastered > 0 ? <Badge tone="sun">{m.mastered} mastered</Badge> : null}
              </div>
              <div className="mt-auto pt-4">
                <div className="flex items-center gap-3"><Meter value={m.percent} label="Progress" /><span className="text-sm font-semibold text-ink tnum">{m.percent}%</span></div>
                <ButtonLink href={`/teach?module=${m.slug}`} className="mt-3 w-full" variant="secondary">Open module</ButtonLink>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}

export default function TeachPage() {
  return <RequireChild><Suspense fallback={<div className="py-20 text-center"><Skeleton className="mx-auto h-10 w-48" /></div>}><TeachInner /></Suspense></RequireChild>;
}
