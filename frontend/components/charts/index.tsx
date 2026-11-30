'use client';
// A tiny, zero-dependency chart library built on SVG and HTML, designed to be accessible,
// responsive, and readable without hover interactions.
import { useMemo, useRef, useState, useEffect } from 'react';
import { BarChart3, Table2 } from 'lucide-react';
import { cx } from '@/components/ui/core';

// Palette used across the charts
const C = {
  series: '#4f46e5', // brand-600
  grid: '#e5e7eb',   // gray-200
  axis: '#d1d5db',   // gray-300
  muted: '#6b7280',  // gray-500
  ink2: '#374151',   // gray-700
  ramp: ['#e0e7ff', '#a5b4fc', '#6366f1', '#4338ca', '#312e81'] // brand-ramp
};

// Simple hook to measure container width
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const obs = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceTicks(max: number, count = 4) {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
  const top = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = 0; v <= top + 1e-9; v += step) ticks.push(Math.round(v * 100) / 100);
  return ticks;
}

const fmtTick = (v: number) => (v >= 10000 ? `${Math.round(v / 1000)}K` : Number.isInteger(v) ? v.toLocaleString() : v.toFixed(1));

interface TipState { x: number; y: number; title: string; lines: { label: string; value: string }[] }

function Tooltip({ tip }: { tip: TipState | null }) {
  if (!tip) return null;
  return (
    <div role="tooltip" className="pointer-events-none absolute z-10 min-w-28 -translate-x-1/2 -translate-y-full rounded-xl border border-line bg-white px-3 py-2 text-xs shadow-pop"
      style={{ left: tip.x, top: tip.y - 10 }}>
      <div className="mb-1 font-medium text-muted">{tip.title}</div>
      {tip.lines.map((l) => (
        <div key={l.label} className="flex items-center gap-2 whitespace-nowrap">
          <span className="inline-block h-0.5 w-3 rounded" style={{ background: C.series }} aria-hidden />
          <span className="text-sm font-semibold text-ink tnum">{l.value}</span>
          <span className="text-muted">{l.label}</span>
        </div>
      ))}
    </div>
  );
}

// ---------- chart card with table view ----------
export interface TableSpec { columns: string[]; rows: (string | number | null)[][] }
export function ChartCard({ title, subtitle, table, children, action, className, empty }: { title: string; subtitle?: string; table: TableSpec; children: React.ReactNode; action?: React.ReactNode; className?: string; empty?: string | false }) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  return (
    <section className={cx('rounded-2xl border border-line bg-white p-5 shadow-card', className)}>
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-sm text-muted">{subtitle}</p> : null}
        </div>
        <div className="flex items-center gap-2">
          {action}
          <div className="inline-flex rounded-lg border border-line p-0.5" role="radiogroup" aria-label={`${title}: view as`}>
            {(['chart', 'table'] as const).map((v) => {
              const Icon = v === 'chart' ? BarChart3 : Table2;
              return (
                <button key={v} type="button" role="radio" aria-checked={view === v} aria-label={v === 'chart' ? 'Chart' : 'Table'} title={v === 'chart' ? 'Chart' : 'Table'} onClick={() => setView(v)}
                  className={cx('inline-flex size-7 items-center justify-center rounded-md transition-colors', view === v ? 'bg-brand-50 text-brand-700' : 'text-muted hover:text-ink')}>
                  <Icon className="size-4" aria-hidden />
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {empty ? <p className="py-10 text-center text-sm text-muted">{empty}</p> : view === 'chart' ? children : (
        <div className="max-h-80 overflow-auto rounded-xl border border-line-soft">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-canvas text-xs uppercase tracking-wide text-muted">
              <tr>{table.columns.map((c) => <th key={c} scope="col" className="px-3 py-2 font-semibold">{c}</th>)}</tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-t border-line-soft">
                  {r.map((cell, j) => <td key={j} className={cx('px-3 py-2', j > 0 && 'tnum')}>{cell == null || cell === '' ? '-' : cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

// ---------- vertical columns ----------
export function ColumnChart({ data, height = 180, unit = '', labelEvery }: { data: { label: string; value: number; title?: string }[]; height?: number; unit?: string; labelEvery?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [tip, setTip] = useState<TipState | null>(null);
  const padL = 30, padB = 24, padT = 16;
  const plotH = height - padB - padT;
  const ticks = useMemo(() => niceTicks(Math.max(1, ...data.map((d) => d.value)), 3), [data]);
  const top = ticks[ticks.length - 1];
  const plotW = Math.max(0, width - padL - 4);
  const band = data.length ? plotW / data.length : 0;
  const barW = Math.min(24, Math.max(4, band - 6));
  const every = labelEvery || Math.max(1, Math.ceil(data.length / Math.max(1, Math.floor(plotW / 44))));
  const maxidx = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0);
  const y = (v: number) => padT + plotH - (v / top) * plotH;

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 ? (
        <svg width={width} height={height} role="img" aria-label={`Column chart with ${data.length} values`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={width} y1={y(t)} y2={y(t)} stroke={t === 0 ? C.axis : C.grid} strokeWidth={1} />
              <text x={padL - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={C.muted} className="tnum">{fmtTick(t)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const cx0 = padL + band * i + band / 2;
            const h = Math.max(d.value > 0 ? 2 : 0, (d.value / top) * plotH);
            const r = Math.min(4, h, barW / 2);
            const x0 = cx0 - barW / 2, y0 = padT + plotH - h;
            const path = h > 0 ? `M${x0},${padT + plotH} V${y0 + r} Q${x0},${y0} ${x0 + r},${y0} H${x0 + barW - r} Q${x0 + barW},${y0} ${x0 + barW},${y0 + r} V${padT + plotH} Z` : '';
            const show = () => setTip({ x: cx0, y: y0, title: d.title || d.label, lines: [{ label: unit, value: String(d.value) }] });
            return (
              <g key={`${d.label}-${i}`}>
                {path ? <path d={path} fill={C.series} opacity={tip && tip.title !== (d.title || d.label) ? 0.55 : 1} /> : null}
                <rect x={padL + band * i} y={padT} width={band} height={plotH} fill="transparent" tabIndex={0} aria-label={`${d.title || d.label}: ${d.value} ${unit}`}
                  onPointerEnter={show} onPointerLeave={() => setTip(null)} onFocus={show} onBlur={() => setTip(null)} className="cursor-default focus:outline-none" />
                {i % every === 0 || i === data.length - 1 ? <text x={cx0} y={height - 6} textAnchor="middle" fontSize={11} fill={C.muted}>{d.label}</text> : null}
                {i === maxidx && d.value > 0 ? <text x={cx0} y={y0 - 5} textAnchor="middle" fontSize={11} fontWeight={600} fill={C.ink2}>{d.value}</text> : null}
              </g>
            );
          })}
        </svg>
      ) : null}
      <Tooltip tip={tip} />
    </div>
  );
}

// ---------- ranked horizontal bars ----------
export function HBarChart({ data, unit = '', max }: { data: { label: string; value: number; note?: string }[]; unit?: string; max?: number }) {
  const top = max || Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="flex flex-col gap-3" aria-label="Bar chart">
      {data.map((d) => (
        <li key={d.label} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3 sm:grid-cols-[minmax(0,12rem)_1fr]" title={`${d.label}: ${d.value} ${unit}`}>
          <span className="truncate text-sm text-ink-2" title={d.label}>{d.label}</span>
          <span className="flex items-center gap-2">
            <span className="relative h-3.5 flex-1">
              <span className="absolute inset-y-0 left-0 rounded-r-[4px]" style={{ width: `${Math.max(2, (d.value / top) * 100)}%`, background: C.series }} />
            </span>
            <span className="w-24 shrink-0 text-right text-sm font-semibold text-ink tnum">{d.value}{unit ? <span className="ml-1 text-xs font-normal text-muted">{unit}</span> : null}</span>
          </span>
          {d.note ? <span className="col-span-2 -mt-2 text-xs text-muted sm:col-start-2">{d.note}</span> : null}
        </li>
      ))}
    </ul>
  );
}

// ---------- heat grid (rows x columns, one-hue ramp) ----------
const rampStep = (v: number, max: number) => (v <= 0 || max <= 0 ? C.ramp[0] : C.ramp[Math.min(C.ramp.length - 1, 1 + Math.floor((v / max) * (C.ramp.length - 2) + 0.0001))]);

export function HeatGrid({ rows, cols, values, unit = 'episodes' }: { rows: string[]; cols: string[]; values: number[][]; unit?: string }) {
  const max = Math.max(0, ...values.flat());
  const [tip, setTip] = useState<{ r: number; c: number } | null>(null);
  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full border-separate" style={{ borderSpacing: 3 }} aria-label="Heat map">
          <thead>
            <tr><th className="w-12" />{cols.map((c) => <th key={c} scope="col" className="px-1 pb-1 text-center text-[11px] font-medium text-muted">{c}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={r}>
                <th scope="row" className="pr-2 text-left text-[11px] font-medium text-muted">{r}</th>
                {cols.map((c, ci) => {
                  const v = values[ri]?.[ci] ?? 0;
                  const active = tip && tip.r === ri && tip.c === ci;
                  return (
                    <td key={c} tabIndex={0} aria-label={`${r} ${c}: ${v} ${unit}`} onPointerEnter={() => setTip({ r: ri, c: ci })} onPointerLeave={() => setTip(null)} onFocus={() => setTip({ r: ri, c: ci })} onBlur={() => setTip(null)}
                      className={cx('h-9 min-w-9 rounded-md text-center text-xs font-semibold transition-shadow focus:outline-none', active && 'ring-2 ring-ink/50')}
                      style={{ background: rampStep(v, max), color: v / (max || 1) > 0.55 ? '#fff' : C.ink2 }}>
                      {active ? v : ''}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex items-center gap-2 text-xs text-muted">
        <span>0</span>
        <span className="flex overflow-hidden rounded">{C.ramp.map((col) => <span key={col} className="h-2.5 w-6" style={{ background: col }} />)}</span>
        <span>{max} {unit}</span>
        {tip ? <span className="ml-auto font-medium text-ink-2">{rows[tip.r]}, {cols[tip.c]}: {values[tip.r]?.[tip.c] ?? 0} {unit}</span> : null}
      </div>
    </div>
  );
}

// ---------- calendar heat (one square per day) ----------
export function CalendarHeat({ days, from, to, unit = 'episodes' }: { days: { date: string; value: number }[]; from: string; to: string; unit?: string }) {
  const byDate = new Map(days.map((d) => [d.date, d.value]));
  const max = Math.max(0, ...days.map((d) => d.value));
  const list: string[] = [];
  for (let d = new Date(`${from}T12:00:00Z`); d.toISOString().slice(0, 10) <= to; d.setUTCDate(d.getUTCDate() + 1)) list.push(d.toISOString().slice(0, 10));
  const lead = list.length ? (new Date(`${list[0]}T12:00:00Z`).getUTCDay() + 6) % 7 : 0; // weeks start Monday
  const cells: (string | null)[] = [...Array(lead).fill(null), ...list];
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  const [hover, setHover] = useState<string | null>(null);

  return (
    <div>
      <div className="flex gap-[3px] overflow-x-auto pb-1" aria-label="Calendar of episodes per day">
        <div className="mr-1 grid grid-rows-7 gap-[3px] text-[10px] text-muted">{['Mon', '', 'Wed', '', 'Fri', '', 'Sun'].map((l, i) => <span key={i} className="flex h-4 items-center">{l}</span>)}</div>
        {weeks.map((w, wi) => (
          <div key={wi} className="grid grid-rows-7 gap-[3px]">
            {Array.from({ length: 7 }, (_, di) => w[di] ?? null).map((d, di) => d ? (
              <span key={d} tabIndex={0} aria-label={`${d}: ${byDate.get(d) || 0} ${unit}`} onPointerEnter={() => setHover(d)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(d)} onBlur={() => setHover(null)}
                className={cx('size-4 rounded-[4px] focus:outline-none', hover === d && 'ring-2 ring-ink/50')} style={{ background: rampStep(byDate.get(d) || 0, max) }} />
            ) : <span key={`x${di}`} className="size-4" />)}
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
        <span>Fewer</span>
        <span className="flex overflow-hidden rounded">{C.ramp.map((col) => <span key={col} className="h-2.5 w-5" style={{ background: col }} />)}</span>
        <span>More</span>
        {hover ? <span className="ml-auto font-medium text-ink-2">{new Date(`${hover}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' })}: {byDate.get(hover) || 0} {unit}</span> : null}
      </div>
    </div>
  );
}

// ---------- single-series line with crosshair ----------
export function LineChart({ data, height = 170, unit = '', yMax, yMin = 0, ticks: tickCount = 3 }: { data: { label: string; value: number | null; title?: string }[]; height?: number; unit?: string; yMax?: number; yMin?: number; ticks?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 30, padR = 12, padB = 24, padT = 14;
  const plotW = Math.max(0, width - padL - padR), plotH = height - padB - padT;
  const values = data.map((d) => d.value).filter((v): v is number => v !== null);
  // with a fixed yMax (e.g. mood 1-5) never draw a tick above the plot
  const ticks = niceTicks(yMax ?? Math.max(1, ...values), tickCount).filter((t) => t >= yMin && (yMax === undefined || t <= yMax));
  const top = yMax ?? ticks[ticks.length - 1];
  const x = (i: number) => padL + (data.length <= 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
  const y = (v: number) => padT + plotH - ((v - yMin) / ((top - yMin) || 1)) * plotH;
  const segments: string[] = [];
  let cur = '';
  data.forEach((d, i) => {
    if (d.value === null) { if (cur) segments.push(cur); cur = ''; return; }
    cur += `${cur ? 'L' : 'M'}${x(i)},${y(d.value)}`;
  });
  if (cur) segments.push(cur);

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 ? (
        <svg width={width} height={height} role="img" aria-label={`Line chart with ${values.length} data points`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={width - padR} y1={y(t)} y2={y(t)} stroke={t === yMin ? C.axis : C.grid} strokeWidth={1} />
              <text x={padL - 6} y={y(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={C.muted} className="tnum">{fmtTick(t)}</text>
            </g>
          ))}
          {segments.map((seg, i) => <path key={i} d={seg} fill="none" stroke={C.series} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
          {data.map((d, i) => d.value !== null ? (
            <circle key={i} cx={x(i)} cy={y(d.value)} r={hover === i ? 4.5 : 2.5} fill={hover === i ? C.series : '#fff'} stroke={C.series} strokeWidth={1.5} style={{ transition: 'r 0.1s' }} />
          ) : null)}
          {hover !== null && data[hover].value !== null ? (
            <line x1={x(hover)} x2={x(hover)} y1={padT} y2={padT + plotH} stroke={C.axis} strokeDasharray="4 4" />
          ) : null}
          {data.map((d, i) => (
            <rect key={`hit-${i}`} x={x(i) - (plotW / data.length) / 2} y={padT} width={plotW / data.length} height={plotH} fill="transparent"
              onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} />
          ))}
        </svg>
      ) : null}
      {hover !== null && data[hover].value !== null ? (
        <div className="pointer-events-none absolute z-10 min-w-28 -translate-x-1/2 -translate-y-full rounded-xl border border-line bg-white px-3 py-2 text-xs shadow-pop"
          style={{ left: x(hover), top: y(data[hover].value!) - 10 }}>
          <div className="mb-1 font-medium text-muted">{data[hover].title || data[hover].label}</div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span className="inline-block h-0.5 w-3 rounded" style={{ background: C.series }} aria-hidden />
            <span className="text-sm font-semibold text-ink tnum">{data[hover].value} {unit}</span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
