'use client';
import { forwardRef, useId, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { cx } from './core';

const CONTROL = 'w-full rounded-xl border border-line bg-white px-3 text-sm text-ink placeholder:text-muted focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:bg-canvas disabled:opacity-70';
const CONTROL_ERROR = 'border-rose-400 focus:border-rose-500 focus:ring-rose-100';
export function Field({ label, htmlFor, optional, error, hint, className, children }: {
  label: React.ReactNode; htmlFor?: string; optional?: boolean; error?: React.ReactNode; hint?: React.ReactNode; className?: string; children: React.ReactNode;
}) {
  const heading = <>{label}{optional ? <span className="ml-1 font-normal text-muted">(optional)</span> : null}</>;
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {htmlFor ? <label htmlFor={htmlFor} className="text-sm font-medium text-ink">{heading}</label> : <div className="text-sm font-medium text-ink">{heading}</div>}
      {children}
      {error ? <p className="text-xs font-medium text-rose-700">{error}</p> : hint ? <p className="text-xs text-muted">{hint}</p> : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return (
    <input ref={ref} className={cx(CONTROL, 'h-11', props['aria-invalid'] && CONTROL_ERROR, className)} {...props} />
  );
});
Input.displayName = 'Input';

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea ref={ref} className={cx(CONTROL, 'min-h-24 py-2.5', props['aria-invalid'] && CONTROL_ERROR, className)} {...props} />
  );
});
Textarea.displayName = 'Textarea';

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select({ className, ...props }, ref) {
  return <select ref={ref} className={cx(CONTROL, 'h-11', props['aria-invalid'] && CONTROL_ERROR, className)} {...props} />;
});
Select.displayName = 'Select';

export function TextField({ label, hint, error, optional, id, ...props }: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string; hint?: React.ReactNode; error?: React.ReactNode; optional?: boolean;
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  return <Field label={label} htmlFor={inputId} hint={hint} error={error} optional={optional}>
    <Input {...props} id={inputId} aria-invalid={!!error || props['aria-invalid']} />
  </Field>;
}

export function Checkbox({ checked, onChange, label, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: React.ReactNode; disabled?: boolean }) {
  return <label className={cx('inline-flex items-start gap-2.5 text-sm text-ink-2', disabled && 'cursor-not-allowed opacity-60')}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} className="mt-0.5 size-4 rounded border-line accent-brand-600 focus:ring-brand-300" />
    <span>{label}</span>
  </label>;
}

export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (checked: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  return <div className={cx('flex items-center justify-between gap-4', disabled && 'opacity-60')}>
    <span><span className="block text-sm font-medium text-ink">{label}</span>{description ? <span className="mt-0.5 block text-xs text-muted">{description}</span> : null}</span>
    <button type="button" role="switch" aria-label={label} aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className={cx('relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2', checked ? 'bg-brand-600' : 'bg-slate-300')}>
      <span className={cx('absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-5' : 'translate-x-0.5')} />
    </button>
  </div>;
}

/** Multi-select chips from suggestions, plus "add your own". */
export function ChipPicker({ options, value, onChange, label, allowCustom = true, max = 12 }: { options: string[]; value: string[]; onChange: (v: string[]) => void; label: string; allowCustom?: boolean; max?: number }) {
  const [draft, setDraft] = useState('');
  const all = [...new Set([...options, ...value])];
  const toggle = (o: string) => onChange(value.includes(o) ? value.filter((x) => x !== o) : value.length < max ? [...value, o] : value);
  const addDraft = () => { const v = draft.trim(); if (v && !value.includes(v) && value.length < max) onChange([...value, v]); setDraft(''); };
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {all.map((o) => {
        const on = value.includes(o);
        return (
          <button key={o} type="button" aria-pressed={on} onClick={() => toggle(o)}
            className={cx('inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors', on ? 'border-brand-600 bg-brand-600 text-white' : 'border-line bg-white text-ink-2 hover:border-brand-200 hover:bg-brand-50')}>
            {on ? <Check className="size-3.5" aria-hidden /> : null}{o}
          </button>
        );
      })}
      {allowCustom ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-dashed border-line bg-white pl-3 pr-1">
          <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addDraft(); } }}
            placeholder="Add your own" aria-label={`Add to ${label}`} className="h-8 w-28 bg-transparent text-sm focus:outline-none" maxLength={60} />
          <button type="button" onClick={addDraft} aria-label="Add" className="inline-flex size-7 items-center justify-center rounded-full text-brand-700 hover:bg-brand-50"><Plus className="size-4" /></button>
        </span>
      ) : null}
    </div>
  );
}

/** Free-text list editor (one item per row), used for calm-plan steps, routine steps, interests. */
export function ListEditor({ value, onChange, placeholder, label, max = 12, numbered = false, maxLength = 160 }: { value: string[]; onChange: (v: string[]) => void; placeholder: string; label: string; max?: number; numbered?: boolean; maxLength?: number }) {
  const [draft, setDraft] = useState('');
  const add = () => { const v = draft.trim(); if (v && value.length < max) onChange([...value, v]); setDraft(''); };
  return (
    <div className="flex flex-col gap-2" role="group" aria-label={label}>
      {value.length ? (
        <ol className="flex flex-col gap-1.5">
          {value.map((item, i) => (
            <li key={`${item}-${i}`} className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2 text-sm">
              {numbered ? <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">{i + 1}</span> : null}
              <span className="flex-1">{item}</span>
              <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Remove ${item}`} className="inline-flex size-7 items-center justify-center rounded-lg text-muted hover:bg-rose-50 hover:text-rose-700"><X className="size-4" /></button>
            </li>
          ))}
        </ol>
      ) : null}
      {value.length < max ? (
        <div className="flex gap-2">
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={placeholder} aria-label={`New item for ${label}`}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} maxLength={maxLength} />
          <button type="button" onClick={add} className="inline-flex h-11 shrink-0 items-center gap-1 rounded-xl border border-line bg-white px-3 text-sm font-semibold text-brand-700 hover:bg-brand-50"><Plus className="size-4" />Add</button>
        </div>
      ) : null}
    </div>
  );
}

/** 1-5 scale picker with labels (intensity, mood, engagement). */
export function ScalePicker({ value, onChange, label, labels, faces, tone = 'brand' }: { value: number | null; onChange: (v: number) => void; label: string; labels?: Record<number, string>; faces?: Record<number, string>; tone?: 'brand' | 'heat' }) {
  const heat = ['', 'bg-emerald-500', 'bg-lime-500', 'bg-amber-400', 'bg-orange-500', 'bg-rose-600'];
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-2">
      {[1, 2, 3, 4, 5].map((n) => {
        const on = value === n;
        return (
          <button key={n} type="button" role="radio" aria-checked={on} onClick={() => onChange(n)}
            className={cx('flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-2 text-center transition-colors', on ? 'border-brand-600 bg-brand-50 ring-2 ring-brand-200' : 'border-line bg-white hover:border-brand-200')}>
            {faces ? <span className="text-2xl leading-none" aria-hidden>{faces[n]}</span> : <span className={cx('flex size-7 items-center justify-center rounded-full text-sm font-bold', tone === 'heat' ? `${heat[n]} text-white` : 'bg-brand-100 text-brand-800')}>{n}</span>}
            {labels ? <span className="text-[11px] font-medium leading-tight text-ink-2">{labels[n]}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function NumberStepper({ value, onChange, min = 0, max = 600, step = 1, label, unit }: { value: number | null; onChange: (v: number | null) => void; min?: number; max?: number; step?: number; label: string; unit?: string }) {
  const set = (v: number) => onChange(Math.max(min, Math.min(max, Math.round(v * 100) / 100)));
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={() => set((value ?? min) - step)} aria-label={`Decrease ${label}`} className="inline-flex size-11 items-center justify-center rounded-xl border border-line bg-white text-lg font-semibold text-ink-2 hover:bg-brand-50">-</button>
      <div className="relative flex-1">
        <Input type="number" inputMode="decimal" aria-label={label} value={value ?? ''} min={min} max={max} step={step}
          onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))} className="text-center tnum" />
        {unit ? <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm text-muted">{unit}</span> : null}
      </div>
      <button type="button" onClick={() => set((value ?? min) + step)} aria-label={`Increase ${label}`} className="inline-flex size-11 items-center justify-center rounded-xl border border-line bg-white text-lg font-semibold text-ink-2 hover:bg-brand-50">+</button>
    </div>
  );
}
