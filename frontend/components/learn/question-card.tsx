import type { LearnQuestion } from '@/lib/types';
type Result = { correct: boolean; correctIndex: number; explanation: string };

export function QuestionCard({ question, index, value, onChange, result }: {
  question: LearnQuestion; index: number; value?: number; onChange: (choice: number) => void; result?: Result;
}) {
  return <fieldset className="rounded-2xl border border-line p-4">
    <legend className="px-1 text-sm font-semibold text-ink">{index + 1}. {question.q}</legend>
    <div className="mt-2 flex flex-col gap-2">
      {question.options.map((option, i) => {
        const selected = value === i;
        const correct = result?.correctIndex === i;
        const wrong = result && selected && !result.correct;
        return <button key={i} type="button" role="radio" aria-checked={selected} disabled={!!result}
          onClick={() => onChange(i)}
          className={`flex w-full items-start gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${correct ? 'border-emerald-500 bg-emerald-50 text-emerald-950' : wrong ? 'border-rose-400 bg-rose-50 text-rose-900' : selected ? 'border-brand-500 bg-brand-50 text-brand-900' : 'border-line hover:border-brand-300 hover:bg-canvas'}`}>
          <span aria-hidden className="inline-flex size-5 shrink-0 items-center justify-center rounded-full border text-xs">{String.fromCharCode(65 + i)}</span>{option}
        </button>;
      })}
    </div>
    {result ? <p className="mt-3 text-xs text-ink-2">{result.explanation}</p> : null}
  </fieldset>;
}
