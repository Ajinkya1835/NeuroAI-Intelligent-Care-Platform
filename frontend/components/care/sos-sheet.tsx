'use client';
// SOS: the child's personal calm plan in one calm, high-contrast screen, plus a breathing pacer
// and one-tap calls to the care team. Built to be read by anyone looking after the child.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Ban, Heart, MapPin, Pencil, Phone, ShieldAlert, Wind } from 'lucide-react';
import { ButtonLink } from '@/components/ui/core';
import { Modal } from '@/components/ui/overlay';
import { useApi } from '@/lib/hooks';
import type { ChildDetail, Contact } from '@/lib/types';

function Breathing() {
  const [phase, setPhase] = useState<'in' | 'out'>('in');
  useEffect(() => { const t = setInterval(() => setPhase((p) => (p === 'in' ? 'out' : 'in')), 4000); return () => clearInterval(t); }, []);
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl bg-brand-50 p-5" aria-live="polite">
      <div className={`flex size-28 items-center justify-center rounded-full bg-brand-200/70 transition-transform duration-[4000ms] ease-in-out ${phase === 'in' ? 'scale-110' : 'scale-75'}`}>
        <span className="text-sm font-semibold text-brand-800">{phase === 'in' ? 'Breathe in' : 'Breathe out'}</span>
      </div>
      <p className="text-center text-sm text-brand-800">Breathe slowly with the circle. Your calm helps their calm.</p>
    </div>
  );
}

export function SosSheet({ open, onClose, childId }: { open: boolean; onClose: () => void; childId: string | null }) {
  const { data: child } = useApi<ChildDetail>(open && childId ? `/api/children/${childId}` : null);
  const { data: contacts } = useApi<Contact[]>(open && childId ? `/api/children/${childId}/contacts` : null);
  const plan = child?.calmPlan || {};
  const steps = plan.steps || [];
  const hasPlan = steps.length || (plan.helps || []).length;

  return (
    <Modal open={open} onClose={onClose} size="lg" title={<span className="flex items-center gap-2"><ShieldAlert className="size-5 text-rose-600" />Calm plan{child ? ` for ${child.name}` : ''}</span>}
      description="Stay close, keep your voice low, and go one step at a time.">
      <div className="flex flex-col gap-5">
        {!hasPlan ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            No calm plan yet. Until there is one: keep everyone safe, lower noise and light, use few words, and give time.
            <div className="mt-3"><ButtonLink href="/child#calm-plan" size="sm" icon={Pencil} onClick={onClose}>Create the calm plan</ButtonLink></div>
          </div>
        ) : null}

        {steps.length ? (
          <ol className="flex flex-col gap-2">
            {steps.map((s, i) => (
              <li key={i} className="flex gap-3 rounded-2xl border border-line bg-white p-4 text-[15px] font-medium text-ink">
                <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-bold text-white">{i + 1}</span>
                <span className="pt-1">{s}</span>
              </li>
            ))}
          </ol>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          {(plan.helps || []).length ? (
            <div className="rounded-2xl bg-emerald-50 p-4">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-emerald-900"><Heart className="size-4" />What helps</h3>
              <ul className="list-inside list-disc text-sm text-emerald-900">{plan.helps!.map((h) => <li key={h}>{h}</li>)}</ul>
            </div>
          ) : null}
          {(plan.avoid || []).length ? (
            <div className="rounded-2xl bg-rose-50 p-4">
              <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-rose-900"><Ban className="size-4" />Please avoid</h3>
              <ul className="list-inside list-disc text-sm text-rose-900">{plan.avoid!.map((h) => <li key={h}>{h}</li>)}</ul>
            </div>
          ) : null}
        </div>

        {plan.safePlace ? <p className="flex items-center gap-2 rounded-2xl bg-sun-soft p-4 text-sm text-amber-900"><MapPin className="size-4 shrink-0" />Safe place: <strong>{plan.safePlace}</strong></p> : null}

        <Breathing />

        {(contacts || []).filter((c) => c.phone).length ? (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-ink">Call someone</h3>
            <div className="flex flex-wrap gap-2">
              {contacts!.filter((c) => c.phone).slice(0, 4).map((c) => (
                <a key={c._id} href={`tel:${c.phone!.replace(/[^0-9+]/g, '')}`} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line bg-white px-4 text-sm font-semibold text-ink hover:bg-brand-50">
                  <Phone className="size-4 text-brand-600" />{c.name}{c.role ? <span className="font-normal text-muted">({c.role})</span> : null}
                </a>
              ))}
            </div>
          </div>
        ) : null}

        <p className="flex items-start gap-2 text-xs text-muted"><Wind className="mt-0.5 size-3.5 shrink-0" />If anyone is in danger or hurt, call your local emergency number (112 in India). After things settle, you can <Link href="/episodes?log=1" onClick={onClose} className="font-semibold text-brand-700 underline">log the episode</Link>.</p>
      </div>
    </Modal>
  );
}
