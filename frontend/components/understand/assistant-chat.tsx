'use client';
// "Ask NeuroAI": questions about the child's own records. Common questions are answered from the
// // records on the server (no AI needed); open questions use AI only if the parent switched it on.
import { useEffect, useRef, useState } from 'react';
import { MessageCircleQuestion, Send } from 'lucide-react';
import { Button, Card, CardHeader, Spinner, cx } from '@/components/ui/core';
import { Input } from '@/components/ui/form';
import { useToast } from '@/components/ui/overlay';
import { errorMessage, post } from '@/lib/api';
import { firstName } from '@/lib/format';
import type { AssistantReply } from '@/lib/types';
import { SourceBadge } from './summary-section';

interface Message { id: number; role: 'user' | 'assistant'; text: string; source?: AssistantReply['source'] }

const PRESETS = [
  'What are the top triggers?',
  'When do episodes usually happen?',
  'What happened in the latest episode?',
  'How are today\'s routines going?',
  'Is there any home practice?',
  'What did the therapist say?',
  'How are the goals going?',
  'How are sleep and mood?',
  'What helps to calm down?'
];

const welcome = (name: string): Message => ({
  id: 0, role: 'assistant', source: 'help',
  text: `Hi! Ask me about ${name}'s records: triggers, timing, the latest episode, routines, home practice, therapist notes, goals, sleep and what helps. Tap a question below or type your own.`
});

export function AssistantChat({ childId, childName, aiEnabled }: { childId: string; childName: string; aiEnabled: boolean }) {
  const name = firstName(childName);
  const [messages, setMessages] = useState<Message[]>([welcome(name)]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, busy]);

  async function ask(q: string) {
    const text = q.trim();
    if (!text || busy) return;
    setInput('');
    setMessages((m) => [...m, { id: Date.now(), role: 'user', text }]);
    setBusy(true);
    try {
      const reply = await post<AssistantReply>(`/api/children/${childId}/assistant`, { message: text });
      setMessages((m) => [...m, { id: Date.now(), role: 'assistant', text: reply.reply, source: reply.source }]);
    } catch (err) {
      toast(errorMessage(err), 'bad');
      setMessages((m) => [...m, { id: Date.now(), role: 'assistant', text: 'Sorry, I ran into a problem looking that up. Please try again.', source: 'help' }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader icon={MessageCircleQuestion} title="Ask NeuroAI" subtitle={aiEnabled ? 'Answers use your records and an AI model.' : 'Answers are built directly from your records.'} />
      
      <div className="flex flex-col gap-4">
        {messages.map((m) => (
          <div key={m.id} className={cx('flex flex-col gap-1.5 max-w-[85%]', m.role === 'user' ? 'self-end items-end' : 'self-start items-start')}>
            {m.role === 'assistant' && m.source ? <SourceBadge source={m.source} answer /> : null}
            <div className={cx('rounded-2xl px-4 py-2.5 text-sm', m.role === 'user' ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md border border-line bg-white text-ink')}>
              {m.text}
            </div>
          </div>
        ))}
        {busy ? <div className="flex items-start"><div className="rounded-2xl rounded-bl-md border border-line bg-white px-4 py-2.5"><Spinner label="Looking through the records" /></div></div> : null}
        <div ref={endRef} />
      </div>

      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Suggested questions">
        {PRESETS.map((p) => (
          <button key={p} type="button" disabled={busy} onClick={() => ask(p)}
            className="inline-flex min-h-9 items-center rounded-full border border-line bg-white px-3 py-1.5 text-sm font-medium text-ink-2 transition-colors hover:border-brand-200 hover:bg-brand-50 disabled:opacity-50">
            {p}
          </button>
        ))}
      </div>

      <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
        <label htmlFor="assistant-question" className="sr-only">Your question</label>
        <Input id="assistant-question" value={input} onChange={(e) => setInput(e.target.value)} maxLength={300}
          placeholder={`Ask about ${name}...`} autoComplete="off" disabled={busy} />
        <Button type="submit" icon={Send} disabled={!input.trim() || busy} aria-label="Send question" className="shrink-0">
          <span className="hidden sm:inline">Ask</span>
        </Button>
      </form>
      <p className="mt-2 text-xs text-muted">Not medical advice. For safety concerns contact a professional.</p>
    </Card>
  );
}
