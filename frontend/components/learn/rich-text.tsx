// Tiny renderer for lesson text, built from React nodes only (never raw HTML).
// Blank line = new block, "- " = bullet, "> " = callout, **bold**, *italic*.
import { Fragment } from 'react';
import { Info } from 'lucide-react';

function inline(text: string, keyBase: string): React.ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean).map((part, i) => {
    const key = `${keyBase}-${i}`;
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) return <strong key={key} className="font-semibold text-ink">{part.slice(2, -2)}</strong>;
    if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) return <em key={key}>{part.slice(1, -1)}</em>;
    return <Fragment key={key}>{part}</Fragment>;
  });
}

type Chunk = { kind: 'p' | 'ul' | 'callout'; lines: string[] };

/** Split one block into paragraphs, bullet lists and callouts (they can be mixed inside a block). */
function chunks(block: string): Chunk[] {
  const out: Chunk[] = [];
  for (const raw of block.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const kind: Chunk['kind'] = /^\s*[-*]\s+/.test(line) ? 'ul' : line.startsWith('>') ? 'callout' : 'p';
    const text = kind === 'ul' ? line.replace(/^\s*[-*]\s+/, '') : kind === 'callout' ? line.replace(/^>\s?/, '') : line.trim();
    const last = out[out.length - 1];
    if (last && last.kind === kind) last.lines.push(text);
    else out.push({ kind, lines: [text] });
  }
  return out;
}

export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = (text || '').trim().split(/\n{2,}/);
  return (
    <div className={className || 'flex flex-col gap-4 text-[16px] leading-relaxed text-ink-2'}>
      {blocks.flatMap((block, bi) => chunks(block).map((c, ci) => {
        const key = `${bi}-${ci}`;
        if (c.kind === 'ul') {
          return (
            <ul key={key} className="flex flex-col gap-1.5 pl-1">
              {c.lines.map((l, li) => <li key={li} className="flex gap-2.5"><span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-brand-500" aria-hidden /><span>{inline(l, `${key}-${li}`)}</span></li>)}
            </ul>
          );
        }
        if (c.kind === 'callout') {
          return (
            <div key={key} className="flex gap-3 rounded-2xl border-l-4 border-brand-400 bg-brand-50 px-4 py-3 text-brand-900">
              <Info className="mt-1 size-4 shrink-0" aria-hidden />
              <p>{inline(c.lines.join(' '), key)}</p>
            </div>
          );
        }
        return <p key={key}>{inline(c.lines.join(' '), key)}</p>;
      }))}
    </div>
  );
}

