'use client';
// Core building blocks. Calm palette, generous spacing, large touch targets (>= 40px).
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import Link from 'next/link';
import { forwardRef } from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';
import { initials } from '@/lib/format';

/** Join class names; later Tailwind classes win over conflicting earlier ones (overrides work). */
export const cx = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
type ButtonSize = 'sm' | 'md' | 'lg';
const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm disabled:bg-brand-300',
  secondary: 'bg-white text-ink border border-line hover:bg-brand-50 hover:border-brand-200 disabled:text-muted',
  ghost: 'text-ink-2 hover:bg-brand-50 hover:text-ink disabled:text-muted',
  danger: 'bg-rose-600 text-white hover:bg-rose-700 disabled:bg-rose-300',
  soft: 'bg-brand-50 text-brand-700 hover:bg-brand-100 disabled:text-muted'
};
const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3 text-sm gap-1.5 rounded-lg',
  md: 'h-10 px-4 text-sm gap-2 rounded-xl',
  lg: 'h-12 px-5 text-base gap-2 rounded-xl'
};

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant; size?: ButtonSize; loading?: boolean; icon?: LucideIcon; iconRight?: LucideIcon; block?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, icon: Icon, iconRight: IconRight, block = false, className, children, disabled, type = 'button', ...props },
  ref
) {
  return (
    <button ref={ref} type={type} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cx('inline-flex items-center justify-center font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70', SIZES[size], VARIANTS[variant], block && 'w-full', className)} {...props}>
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}
      {children}
      {!loading && IconRight ? <IconRight className="size-4 shrink-0" aria-hidden /> : null}
    </button>
  );
});
Button.displayName = 'Button';

type ButtonLinkProps = Omit<React.ComponentProps<typeof Link>, 'className'> & Pick<ButtonProps, 'variant' | 'size' | 'icon' | 'iconRight' | 'block'> & { className?: string };
export function ButtonLink({ variant = 'primary', size = 'md', icon: Icon, iconRight: IconRight, block = false, className, children, ...props }: ButtonLinkProps) {
  return (
    <Link className={cx('inline-flex items-center justify-center font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2', SIZES[size], VARIANTS[variant], block && 'w-full', className)} {...props}>
      {Icon ? <Icon className="size-4 shrink-0" aria-hidden /> : null}{children}
      {IconRight ? <IconRight className="size-4 shrink-0" aria-hidden /> : null}
    </Link>
  );
}

export function PageHeader({ title, eyebrow, subtitle, actions, className }: { title: React.ReactNode; eyebrow?: React.ReactNode; subtitle?: React.ReactNode; actions?: React.ReactNode; className?: string }) {
  return (
    <header className={cx('mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between', className)}>
      <div className="min-w-0">
        {eyebrow ? <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-brand-700">{eyebrow}</p> : null}
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
    </header>
  );
}

export function Spinner({ label }: { label?: string }) {
  return <span role="status" className="inline-flex items-center gap-2 text-sm text-muted"><Loader2 className="size-4 animate-spin" aria-hidden />{label || <span className="sr-only">Loading</span>}</span>;
}

export function Avatar({ name, size = 'md', className }: { name: string; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const sizes = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-14 text-lg' };
  return <span role="img" aria-label={name} title={name} className={cx('inline-flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-bold text-brand-800', sizes[size], className)}>{initials(name)}</span>;
}

type CardProps<E extends React.ElementType = 'section'> = { as?: E; className?: string } & Omit<React.ComponentPropsWithoutRef<E>, 'as' | 'className'>;
export function Card<E extends React.ElementType = 'section'>({ as, className, ...props }: CardProps<E>) {
  const Component = as || 'section';
  return <Component className={cx('rounded-2xl border border-line bg-white shadow-card', className)} {...props} />;
}

export function CardHeader({ icon: Icon, title, subtitle, action, className }: { icon?: LucideIcon; title: React.ReactNode; subtitle?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-start justify-between gap-3', className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon ? <Icon className="mt-0.5 size-5 shrink-0 text-brand-600" aria-hidden /> : null}
        <div className="min-w-0"><h2 className="font-semibold text-ink">{title}</h2>{subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}</div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}

type BadgeTone = 'brand' | 'info' | 'good' | 'warn' | 'bad' | 'neutral' | 'sun' | 'peach' | 'lilac';
const BADGE_TONES: Record<BadgeTone, string> = {
  brand: 'bg-brand-50 text-brand-700', info: 'bg-brand-50 text-brand-700', good: 'bg-emerald-50 text-emerald-800', warn: 'bg-amber-50 text-amber-800',
  bad: 'bg-rose-50 text-rose-800', neutral: 'bg-canvas text-ink-2', sun: 'bg-sun-50 text-amber-800',
  peach: 'bg-peach-50 text-orange-800', lilac: 'bg-lilac-50 text-violet-800'
};
export function Badge({ children, tone = 'neutral', icon: Icon, className }: { children: React.ReactNode; tone?: BadgeTone; icon?: LucideIcon; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold', BADGE_TONES[tone], className)}>{Icon ? <Icon className="size-3.5" aria-hidden /> : null}{children}</span>;
}

export function Pill({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cx('inline-flex rounded-full bg-canvas px-2.5 py-1 text-xs font-medium text-ink-2', className)}>{children}</span>
  );
}

export function Chips({ items, className }: { items?: readonly string[] | null; className?: string }) {
  const values = (items || []).filter(Boolean);
  if (!values.length) return <span className="text-sm text-muted">Not recorded</span>;
  return (
    <ul className={cx('flex flex-wrap gap-1.5', className)}>
      {values.map((item) => <li key={item}><Pill>{item}</Pill></li>)}
    </ul>
  );
}

export function DefinitionList({ items }: { items: { label: string; value?: React.ReactNode }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-xs font-medium text-muted">{item.label}</dt>
          <dd className="mt-0.5 whitespace-pre-wrap text-sm text-ink-2">{item.value ?? <span className="text-muted">Not recorded</span>}</dd>
        </div>
      ))}
    </dl>
  );
}

type StatTone = 'brand' | 'sun' | 'peach' | 'lilac' | 'good' | 'bad';
export function Stat({ label, value, hint, icon: Icon, tone = 'brand', delta }: {
  label: string; value: React.ReactNode; hint?: React.ReactNode; icon?: LucideIcon; tone?: StatTone;
  delta?: { text: string; good: boolean | null };
}) {
  const tones: Record<StatTone, string> = { brand: 'bg-brand-50 text-brand-700', sun: 'bg-sun-50 text-amber-800', peach: 'bg-peach-50 text-orange-800', lilac: 'bg-lilac-50 text-violet-800', good: 'bg-emerald-50 text-emerald-800', bad: 'bg-rose-50 text-rose-800' };
  return (
    <div className="rounded-2xl border border-line bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-2"><p className="text-xs font-medium text-muted">{label}</p>{Icon ? <span className={cx('inline-flex size-8 items-center justify-center rounded-xl', tones[tone])}><Icon className="size-4" aria-hidden /></span> : null}</div>
      <p className="mt-2 text-xl font-bold text-ink tnum">{value}</p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
      {delta ? <p className={cx('mt-2 text-xs font-medium', delta.good === null ? 'text-muted' : delta.good ? 'text-emerald-700' : 'text-rose-700')}>{delta.text}</p> : null}
    </div>
  );
}

export function Meter({ value, target, label, tone = 'brand' }: { value: number | null; target?: number; label: string; tone?: 'brand' | 'good' }) {
  const current = Math.max(0, Math.min(100, value ?? 0));
  return (
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={current} className="w-full">
      <div className="relative h-2.5 overflow-hidden rounded-full bg-line-soft">
        <span className={cx('block h-full rounded-full transition-[width]', tone === 'good' ? 'bg-emerald-500' : 'bg-brand-500')} style={{ width: `${current}%` }} />
        {target !== undefined ? <span className="absolute inset-y-0 w-0.5 bg-ink/60" style={{ left: `${Math.max(0, Math.min(100, target))}%` }} aria-hidden /> : null}
      </div>
      <span className="sr-only">{value === null ? 'Not reviewed' : `${value} out of 100`}{target !== undefined ? `; target ${target}` : ''}</span>
    </div>
  );
}

export function Segmented<T extends string | number>({ label, value, onChange, options, size = 'md' }: {
  label: string; value: T; onChange: (value: T) => void; options: readonly { value: T; label: string }[]; size?: 'sm' | 'md';
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full gap-1 rounded-xl bg-canvas p-1">
      {options.map((option) => <button key={String(option.value)} type="button" aria-pressed={value === option.value} onClick={() => onChange(option.value)}
        className={cx('rounded-lg font-medium transition-colors', size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-3.5 py-2 text-sm', value === option.value ? 'bg-white text-brand-700 shadow-card' : 'text-ink-2 hover:bg-white/70')}>{option.label}</button>)}
    </div>
  );
}

export function Tabs<T extends string>({ value, onChange, tabs }: {
  value: T; onChange: (value: T) => void; tabs: readonly { value: T; label: string; count?: number }[];
}) {
  return (
    <div role="tablist" className="flex gap-1 border-b border-line">
      {tabs.map((tab) => <button key={tab.value} type="button" role="tab" aria-selected={value === tab.value} onClick={() => onChange(tab.value)}
        className={cx('inline-flex items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium', value === tab.value ? 'border-brand-600 text-brand-700' : 'border-transparent text-muted hover:text-ink')}>
        {tab.label}{tab.count !== undefined ? <span className="rounded-full bg-canvas px-1.5 py-0.5 text-xs">{tab.count}</span> : null}
      </button>)}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, description, action, children, className }: { icon?: LucideIcon; title: string; description?: React.ReactNode; action?: React.ReactNode; children?: React.ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-center rounded-2xl border border-dashed border-line bg-white px-6 py-10 text-center', className)}>
      {Icon ? <Icon className="size-10 text-brand-300" aria-hidden /> : null}
      <h2 className="mt-3 text-lg font-semibold text-ink">{title}</h2>
      {description || children ? <div className="mt-1 max-w-lg text-sm leading-relaxed text-ink-2">{description || children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : 'Something went wrong.';
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
      <span>{message}</span>
      {onRetry ? <button type="button" onClick={onRetry} className="font-semibold underline">Try again</button> : null}
    </div>
  );
}

export function IconButton({ icon: Icon, label, className, ...props }: { icon: LucideIcon; label: string; className?: string } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'>) {
  return (
    <button type="button" aria-label={label} title={label} className={cx('inline-flex size-9 items-center justify-center rounded-lg text-muted transition-colors hover:bg-brand-50 hover:text-brand-700 disabled:opacity-50', className)} {...props}>
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cx('animate-pulse rounded-2xl bg-line-soft', className)} />
  );
}

