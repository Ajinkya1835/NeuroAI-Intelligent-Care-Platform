'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, LogOut, Save, Shield, Trash2, UserRound } from 'lucide-react';
import { Button, Card, CardHeader, PageHeader } from '@/components/ui/core';
import { Field, Input, Select } from '@/components/ui/form';
import { useConfirm, useToast } from '@/components/ui/overlay';
import { useAuth } from '@/lib/auth';
import type { User } from '@/lib/types';
import { del, errorMessage, patch, post } from '@/lib/api';

const ZONES = ['UTC', 'Asia/Kolkata', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Australia/Sydney'];

export default function SettingsPage() {
  const { user, logout, updateUser } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [name, setName] = useState(user?.name || '');
  const [timezone, setTimezone] = useState(user?.timezone || 'UTC');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const accountName = user?.name;
  const accountTimezone = user?.timezone;

  useEffect(() => {
    if (!accountName) return;
    setName(accountName);
    setTimezone(accountTimezone || 'UTC');
  }, [accountName, accountTimezone]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const result = await patch<{ user: User }>('/api/auth/me', { name: name.trim(), timezone });
      updateUser(result.user);
      toast('Profile settings saved');
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (newPassword.length < 8) { setError('Use at least 8 characters for the new password.'); return; }
    if (newPassword !== confirmPassword) { setError('The new passwords do not match.'); return; }
    setBusy(true);
    try {
      await post('/api/auth/password', { currentPassword, newPassword });
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      toast('Password changed. Please sign in again on this device.');
      await logout();
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  async function signOutEverywhere() {
    const ok = await confirm({ title: 'Sign out everywhere?', body: 'All active sessions will be revoked, including this one.', confirmLabel: 'Sign out everywhere' });
    if (!ok) return;
    try { await post('/api/auth/logout-all'); await logout(); }
    catch (err) { toast(errorMessage(err), 'bad'); }
  }

  async function deleteAccount() {
    const ok = await confirm({ title: 'Delete your account?', body: 'This action is permanent. Parent accounts also delete their children’s records.', confirmLabel: 'Delete account', danger: true });
    if (!ok) return;
    setBusy(true); setError('');
    try {
      await del('/api/auth/me', { password: deletePassword, confirm: 'DELETE' });
      await logout();
      router.replace('/login');
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }

  if (!user) return <div className="p-8 text-center text-sm text-muted">Loading account settings…</div>;
  return <div className="mx-auto max-w-3xl">
    <PageHeader eyebrow="Account" title="Settings" subtitle="Manage your account details, password and active sessions." />
    {error ? <p role="alert" className="mb-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
    <div className="flex flex-col gap-5">
      <Card><CardHeader icon={UserRound} title="Profile" subtitle="Your timezone is used for dates and reminders." />
        <form onSubmit={saveProfile} className="flex flex-col gap-4">
          <Field label="Name" htmlFor="settings-name"><Input id="settings-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required /></Field>
          <Field label="Email"><Input value={user.email} readOnly aria-readonly="true" /></Field>
          <Field label="Timezone" htmlFor="settings-timezone"><Select id="settings-timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)}>{[...new Set([...ZONES, timezone])].map((z) => <option key={z} value={z}>{z}</option>)}</Select></Field>
          <div><Button type="submit" icon={Save} loading={busy} disabled={busy}>Save profile</Button></div>
        </form>
      </Card>
      <Card><CardHeader icon={KeyRound} title="Change password" subtitle="Changing your password signs out other devices." />
        <form onSubmit={changePassword} className="flex flex-col gap-4">
          <Field label="Current password" htmlFor="current-password"><Input id="current-password" type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></Field>
          <Field label="New password" htmlFor="new-password" hint="At least 8 characters."><Input id="new-password" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></Field>
          <Field label="Confirm new password" htmlFor="confirm-password"><Input id="confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required /></Field>
          <div><Button type="submit" loading={busy} disabled={busy}>Change password</Button></div>
        </form>
      </Card>
      <Card><CardHeader icon={Shield} title="Sessions" subtitle="Revoke active sessions on other devices." />
        <Button variant="secondary" icon={LogOut} onClick={signOutEverywhere}>Sign out everywhere</Button>
      </Card>
      <Card className="border-rose-200"><CardHeader icon={Trash2} title="Delete account" subtitle="This cannot be undone. Your password is required." />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Password" htmlFor="delete-password" className="flex-1"><Input id="delete-password" type="password" autoComplete="current-password" value={deletePassword} onChange={(e) => setDeletePassword(e.target.value)} /></Field>
          <Button variant="danger" icon={Trash2} disabled={!deletePassword || busy} loading={busy} onClick={deleteAccount}>Delete account</Button>
        </div>
      </Card>
    </div>
  </div>;
}
