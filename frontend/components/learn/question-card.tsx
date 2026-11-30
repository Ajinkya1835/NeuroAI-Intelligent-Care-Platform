'use client';
// One multiple-choice question. Before checking: pick an option. After checking: the right answer
// is marked, a wrong pick is marked, and the explanation is shown.
import { useId } from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { cx } from '@/components/ui/core';
import type { LearnQuestion } from '@/lib/types';

export interface QuestionResult { id: string; choice: number; correct: boolean; correctIndex: number; explanation: string }

export function QuestionCard({ q, number, total, value, result, onPick }: { q: LearnQuestion; number: number; total: number; value: number | undefined; result?: QuestionResult; onPick: (i: number) => void }) {
  const id = useId();
  const locked = !!result;
  return (
    <div className="rounded-2xl border border-line bg-white p-4 sm:p-5">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Question {number} of {total}</p>
      <p id={id} className="mt-1 text-[15px] font-semibold text-ink">{q.q}</p>
      <div role="radiogroup" aria-labelledby={id} className="mt-3 flex flex-col gap-2">
        {q.options.map((opt, i) => {
          const picked = value === i;
          const isAnswer = locked && i === result!.correctIndex;
          const wrongPick = locked && picked && !result!.correct;
          return (
            <button key={i} type="button" role="radio" aria-checked={picked} disabled={locked} onClick={() => onPick(i)}
              className={cx('flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-colors',
                isAnswer ? 'border-emerald-500 bg-emerald-50 text-emerald-950'
                : wrongPick ? 'border-rose-400 bg-rose-50 text-rose-950'
                : picked ? 'border-brand-500 bg-brand-50 text-ink ring-2 ring-brand-100'
                : 'border-line bg-white text-ink hover:border-brand-200 hover:bg-brand-50/60',
                locked && !isAnswer && !wrongPick && 'opacity-70')}>
              <span className={cx('mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold',
                isAnswer ? 'bg-emerald-600 text-white' : wrongPick ? 'bg-rose-600 text-white' : picked ? 'bg-brand-600 text-white' : 'bg-line-soft text-ink-2')} aria-hidden>
                {String.fromCharCode(65 + i)}
              </span>
              <span className="flex-1 pt-0.5">{opt}</span>
              {isAnswer ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" aria-label="Correct answer" /> : null}
              {wrongPick ? <XCircle className="mt-0.5 size-5 shrink-0 text-rose-600" aria-label="Your answer" /> : null}
            </button>
          );
        })}
      </div>
      {locked ? (
        <p role="status" className={cx('mt-3 rounded-xl px-3 py-2.5 text-sm', result!.correct ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-900')}>
          <span className="font-semibold">{result!.correct ? 'Right. ' : 'Not quite. '}</span>{result!.explanation}
        </p>
      ) : null}
    </div>
  );
}
