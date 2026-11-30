'use client';
import type { ReactNode } from 'react';

function inline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let start = 0, match: RegExpExecArray | null, i = 0;
  while ((match = re.exec(text))) {
    if (match.index > start) parts.push(text.slice(start, match.index));
    const bold = match[0].startsWith('**');
    const value = match[0].slice(bold ? 2 : 1, bold ? -2 : -1);
    parts.push(bold ? <strong key={i++}>{value}</strong> : <em key={i++}>{value}</em>);
    start = re.lastIndex;
  }
  if (start < text.length) parts.push(text.slice(start));
  return parts;
}

export function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
  return <div className="flex flex-col gap-3 text-sm leading-relaxed text-ink-2">
    {blocks.map((block, i) => block.split('\n').every((line) => /^\s*-\s+/.test(line)) ? (
      <ul key={i} className="list-disc space-y-1 pl-5">{block.split('\n').map((line, j) => <li key={j}>{inline(line.replace(/^\s*-\s+/, ''))}</li>)}</ul>
    ) : <p key={i}>{block.split('\n').map((line, j) => <span key={j}>{j ? <br /> : null}{inline(line)}</span>)}</p>)}
  </div>;
}
