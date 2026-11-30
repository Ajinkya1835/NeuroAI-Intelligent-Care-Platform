'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Mail } from 'lucide-react';
import { Button } from '@/components/ui/core';
import { TextField } from '@/components/ui/form';
import { errorMessage, post } from '@/lib/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ message: string; devResetUrl?: string } | null>(null);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try { setDone(await post<{ message: string; devResetUrl?: string }>('/api/auth/forgot', { email })); } catch (err) {
      setError(errorMessage(err)); } finally { setBusy(false); }
  }

  return (
    <div>
      <Link href="/login" className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline"><ArrowLeft className="size-4" />Back to log in</Link>
      <h1 className="text-2xl font-bold tracking-tight text-ink">Reset your password</h1>
      <p className="mt-1 text-sm text-muted">Enter your email and we will send you a link to choose a new password.</p>
      {done ? (
        <div className="mt-6 rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-900">
          <p>{done.message}</p>
          {done.devResetUrl ? (
            <p className="mt-3 rounded-xl bg-white p-3 text-xs text-ink-2">
              Development mode: email is not configured, so here is the link directly.{' '}
              <a href={done.devResetUrl.replace(/^https?:\/\/[^/]+/, '')} className="font-semibold text-brand-700 underline">Open the reset link</a>
            </p>
          ) : null}
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
          <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          {error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p> : null}
          <Button type="submit" size="lg" icon={Mail} loading={busy} disabled={!email} block>Send reset link</Button>
        </form>
      )}
    </div>
  );
}
