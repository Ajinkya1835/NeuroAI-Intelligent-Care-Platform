'use client';
// Findings from the rule-based pattern engine, grouped by what they mean for the family.
import { AlertTriangle, CheckCircle2, Info, type LucideIcon } from 'lucide-react';
import { Badge, EmptyState, cx } from '@/components/ui/core';
import type { Finding } from '@/lib/types';

const GROUPS: { kind: Finding['kind']; title: string; tone: 'warn' | 'good' | 'info'; icon: LucideIcon; accent: string }[] = [
  { kind: 'watch', title: 'Keep an eye on', tone: 'warn', icon: AlertTriangle, accent: 'border-l-amber-400' },
  { kind: 'positive', title: 'Going well', tone: 'good', icon: CheckCircle2, accent: 'border-l-emerald-500' },
  { kind: 'info', title: 'Good to know', tone: 'info', icon: Info, accent: 'border-l-sky-400' }
];

export function FindingGroups({ findings }: { findings: Finding[] }) {
  if (!findings.length) {
    return <EmptyState icon={Info} title="Nothing to report yet">Log episodes and daily check-ins for a week or two and patterns will appear here.</EmptyState>;
  }
  return (
    <div className="flex flex-col gap-6">
      {GROUPS.map((g) => {
        const list = findings.filter((f) => f.kind === g.kind);
        if (!list.length) return null;
        return (
          <section key={g.kind} aria-labelledby={`findings-${g.kind}`}>
            <h3 id={`findings-${g.kind}`} className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-ink">
              <Badge tone={g.tone} icon={g.icon}>{g.title}</Badge>
              <span className="text-xs font-normal text-muted">{list.length} {list.length === 1 ? 'finding' : 'findings'}</span>
            </h3>
            <ul className="flex flex-col gap-2.5">
              {list.map((f) => (
                <li key={f.id} className={cx('rounded-xl border border-line-soft border-l-4 bg-canvas/60 p-4', g.accent)}>
                  <p className="text-sm font-semibold text-ink">{f.title}</p>
                  <p className="mt-1 text-sm text-ink-2">{f.detail}</p>
                  {f.suggestion ? <p className="mt-1.5 text-sm text-brand-800"><span className="font-semibold">Try: </span>{f.suggestion}</p> : null}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
