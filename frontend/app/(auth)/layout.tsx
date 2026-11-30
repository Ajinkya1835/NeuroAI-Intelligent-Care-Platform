import Image from 'next/image';
import { CalendarCheck, HeartHandshake, Moon, ShieldCheck } from 'lucide-react';

const POINTS = [
  { icon: HeartHandshake, text: 'One shared picture for parents and therapists' },
  { icon: CalendarCheck, text: 'Routines, episodes, sleep and mood in a few taps' },
  { icon: Moon, text: 'Patterns explained in plain language' },
  { icon: ShieldCheck, text: 'Private by design: you decide who sees your child\'s records' }
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-brand-700 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="absolute -right-24 -top-24 size-96 rounded-full bg-brand-500/40 blur-2xl" />
        <div aria-hidden className="absolute -bottom-32 -left-20 size-96 rounded-full bg-sun/25 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="inline-flex rounded-2xl bg-white p-2">
            <Image src="/neuroai-mark.png" alt="" width={40} height={38} className="h-10 w-auto" priority />
          </span>
          <span className="text-2xl font-bold tracking-tight">NeuroAI</span>
        </div>
        <div className="relative max-w-md">
          <h2 className="text-3xl font-bold leading-tight">Smarter support for brighter tomorrows.</h2>
          <p className="mt-3 text-brand-100">Calm, practical tools for families raising autistic children, and for the therapists who work alongside them.</p>
          <ul className="mt-8 flex flex-col gap-4">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3 text-[15px]">
                <span className="inline-flex size-9 items-center justify-center rounded-xl bg-white/10"><p.icon className="size-5" aria-hidden /></span>{p.text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-brand-100/80">NeuroAI supports care. It does not diagnose or replace professional advice.</p>
      </aside>
      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <Image src="/neuroai-mark.png" alt="" width={40} height={38} className="h-10 w-auto" priority />
            <span className="text-xl font-bold tracking-tight text-ink">Neuro<span className="text-brand-600">AI</span></span>
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
