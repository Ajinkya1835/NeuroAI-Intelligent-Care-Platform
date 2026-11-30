'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { KeyRound } from 'lucide-react';
import { Button } from '@/components/ui/core';
import { TextField } from '@/components/ui/form';
import { errorMessage, post } from '@/lib/api';

function ResetForm() {
  const params = useSearchParams();
  const router = useRouter();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const strong = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) { setError('The two passwords do not match.'); return; }
    setBusy(true); setError('');
    try { await post('/api/auth/reset', { token, password }); router.replace('/login?reset=1'); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  }

  if (!token) return <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">This link is missing its token. <Link href="/forgot-password" className="font-semibold underline">Request a new link</Link>.</p>;
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-ink">Choose a new password</h1>
      <p className="mt-1 text-sm text-muted">For your security this also signs you out on other devices.</p>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <TextField label="New password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} hint="At least 8 characters, with a letter and a number." required />
        <TextField label="Repeat new password" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        {error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p> : null}
        <Button type="submit" size="lg" icon={KeyRound} loading={busy} disabled={!strong || !confirm} block>Save new password</Button>
      </form>
    </div>
  );
}

export default function ResetPasswordPage() {
  return <Suspense><ResetForm /></Suspense>;
}
