'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Stethoscope, UserPlus, UserRound } from 'lucide-react';
import { Button, cx } from '@/components/ui/core';
import { Checkbox, TextField } from '@/components/ui/form';
import { homeFor, useAuth } from '@/lib/auth';
import { errorMessage } from '@/lib/api';
import { browserTimezone } from '@/lib/format';
import type { Role } from '@/lib/types';

export default function SignupPage() {
  const { register } = useAuth();
  const router = useRouter();
  const [role, setRole] = useState<Role>('parent');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const strong = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!agree) { setError('Please confirm you agree to how NeuroAI stores data.'); return; }
    setBusy(true); setError('');
    try {
      const u = await register({ name, email, password, role, timezone: browserTimezone() });
      router.replace(u.role === 'parent' ? '/children/new' : homeFor(u.role));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight text-ink">Create your account</h1>
      <p className="mt-1 text-sm text-muted">It takes a minute. You can invite your child&apos;s therapist afterwards.</p>
      <form onSubmit={submit} className="mt-6 flex flex-col gap-4" noValidate>
        <div role="radiogroup" aria-label="I am a" className="grid grid-cols-2 gap-2">
          {([['parent', 'Parent or carer', UserRound], ['therapist', 'Therapist', Stethoscope]] as const).map(([value, label, Icon]) => (
            <button key={value} type="button" role="radio" aria-checked={role === value} onClick={() => setRole(value)}
              className={cx('flex items-center gap-2.5 rounded-xl border px-3 py-3 text-left text-sm font-semibold transition-colors', role === value ? 'border-brand-600 bg-brand-50 text-brand-800 ring-2 ring-brand-100' : 'border-line bg-white text-ink-2 hover:border-brand-200')}>
              <Icon className="size-5" aria-hidden />{label}
            </button>
          ))}
        </div>
        <TextField label="Your name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
        <TextField label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <TextField label="Password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required
          hint={<span className={strong ? 'text-emerald-700' : ''}>At least 8 characters, with a letter and a number.</span>} />
        <Checkbox checked={agree} onChange={setAgree} label={<span>I understand my child&apos;s records are stored securely and only shared with people I add to the care team.</span>} />
        {error ? <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">{error}</p> : null}
        <Button type="submit" size="lg" icon={UserPlus} loading={busy} disabled={!name || !email || !strong} block>Create account</Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">Already have an account? <Link href="/login" className="font-semibold text-brand-700 hover:underline">Log in</Link></p>
    </div>
  );
}
