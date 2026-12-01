'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogIn, UserRound, Stethoscope } from 'lucide-react';
import { Button } from '@/components/ui/core';
import { TextField } from '@/components/ui/form';
import { homeFor, useAuth } from '@/lib/auth';
import { errorMessage } from '@/lib/api';

const SHOW_DEMO = process.env.NODE_ENV === 'development';
const DEMOS = [
  { email: 'goon@example.com', label: 'Parent', who: 'Goon Sharma', icon: UserRound },
  { email: 'dr.ajinkya@neurocare.com', label: 'Therapist', who: 'Dr. Ajinkya', icon: Stethoscope }
];

function LoginForm() {
  const { login } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const expired = params.get('expired');
  const nextParam = params.get('next');
  const nextPath = nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//') ? nextParam : null;

  async function submit(e: React.FormEvent | undefined, override?: { email: string; password: string }) {
    if (e) e.preventDefault();
    const creds = override || { email, password };
    if (!creds.email || !creds.password) return;
    setBusy(true); setError('');
    try {
      const u = await login(creds.email, creds.password);
      router.replace(nextPath || homeFor(u.role));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-ink">Welcome back</h1>
      <p className="mt-1 text-sm text-muted">Log in to view your child&apos;s care plan.</p>
      
      {expired ? <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">Your session expired. Please log in again.</p> : null}

      <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
        <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <TextField label="Password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p> : null}
        <Button type="submit" size="lg" icon={LogIn} loading={busy} disabled={!email || !password} block>Log in</Button>
      </form>

      <div className="mt-4 flex justify-between text-sm">
        <Link href="/forgot-password" className="font-semibold text-brand-700 hover:underline">Forgot password?</Link>
        <Link href="/signup" className="font-semibold text-brand-700 hover:underline">Create an account</Link>
      </div>

      {SHOW_DEMO ? (
        <div className="mt-8 rounded-2xl border border-dashed border-brand-200 bg-brand-50/60 p-4">
          <p className="text-sm font-semibold text-ink">Try a demo account</p>
          <p className="mt-0.5 text-xs text-muted">Sample data only. Hidden automatically in production builds.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {DEMOS.map((d) => (
              <button key={d.email} type="button" disabled={busy} onClick={() => { setEmail(d.email); setPassword('password123'); submit(undefined, { email: d.email, password: 'password123' }); }}
                className="flex items-center gap-3 rounded-xl border border-line bg-white px-3 py-2.5 text-left transition-colors hover:border-brand-300 disabled:opacity-60">
                <span className="inline-flex size-9 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><d.icon className="size-5" /></span>
                <span><span className="block text-sm font-semibold text-ink">{d.label}</span><span className="block text-xs text-muted">{d.who}</span></span>
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
