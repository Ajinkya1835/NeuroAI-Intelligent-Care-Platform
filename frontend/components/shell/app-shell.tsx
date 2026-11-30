'use client';
// Signed-in layout: sidebar (desktop), top bar with child switcher / notifications / account,
// bottom navigation (mobile), and the global "Log episode" and "SOS" actions.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Bell, Check, ChevronDown, LogOut, Menu, Plus, Settings, ShieldAlert, UserPlus, X } from 'lucide-react';
import { useSWRConfig } from 'swr';
import { Avatar, Button, Spinner, cx } from '@/components/ui/core';
import { useAuth } from '@/lib/auth';
import { ChildProvider, useChild } from '@/lib/child';
import { useApi } from '@/lib/hooks';
import { post } from '@/lib/api';
import { relative } from '@/lib/format';
import type { Episode, Notification } from '@/lib/types';
import { EpisodeForm } from '@/components/care/episode-form';
import { SosSheet } from '@/components/care/sos-sheet';
import { BOTTOM_NAV, allItems, navFor } from './nav';

interface ShellActions { logEpisode: (episode?: Episode | null) => void; openSos: () => void }
const ShellContext = createContext<ShellActions>({ logEpisode: () => {}, openSos: () => {} });
export const useShell = () => useContext(ShellContext);

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);
  return { open, setOpen, ref };
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const { user } = useAuth();
  const pathname = usePathname();
  if (!user) return null;
  const groups = navFor(user.role);
  return (
    <nav className="flex flex-col gap-6">
      {groups.map((g) => (
        <div key={g.label}>
          <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted">{g.label}</p>
          <ul className="flex flex-col gap-0.5">
            {g.items.map((i) => {
              const active = pathname === i.href || (i.href !== '/dashboard' && pathname.startsWith(i.href));
              return (
                <li key={i.href}>
                  <Link href={i.href} onClick={onNavigate} className={cx('flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors', active ? 'bg-brand-50 text-brand-700' : 'text-ink-2 hover:bg-bg hover:text-ink')}>
                    <i.icon className={cx('size-4', active ? 'text-brand-600' : 'text-muted')} />
                    {i.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function ChildSwitcher() {
  const { children, child, setChildId } = useChild();
  const { open, setOpen, ref } = usePopover();
  if (!child) return null;
  if (children.length <= 1) {
    return <span className="truncate text-sm font-semibold text-ink">{child.name}</span>;
  }
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-ink hover:bg-bg">
        {child.name} <ChevronDown className="size-4 text-muted" />
      </button>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-48 rounded-xl border border-line bg-white p-1 shadow-pop">
          {children.map((c) => (
            <button key={c._id} type="button" onClick={() => { setChildId(c._id); setOpen(false); }} className="flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm text-ink hover:bg-bg">
              {c.name} {c._id === child._id && <Check className="size-4 text-brand-600" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function NotificationBell() {
  const { data } = useApi<{ notifications: Notification[]; unreadCount: number }>('/api/notifications');
  const { open, setOpen, ref } = usePopover();
  if (!data || data.unreadCount === 0) return <button type="button" className="rounded-lg p-2 text-muted hover:bg-bg"><Bell className="size-5" /></button>;
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(!open)} className="relative rounded-lg p-2 text-muted hover:bg-bg">
        <Bell className="size-5" />
        <span className="absolute right-1.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white ring-2 ring-white">{data.unreadCount}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-80 rounded-xl border border-line bg-white shadow-pop">
          <div className="border-b border-line p-3 text-sm font-semibold">Notifications</div>
          <div className="max-h-80 overflow-y-auto p-2">
            {data.notifications.map((n) => (
              <Link key={n._id} href={n.link || '#'} onClick={() => setOpen(false)} className="block rounded-lg p-2 text-left hover:bg-bg">
                <p className="text-sm font-medium text-ink">{n.title}</p>
                {n.body && <p className="text-xs text-muted line-clamp-2">{n.body}</p>}
                <p className="mt-1 text-[10px] text-muted">{relative(n.createdAt)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const { open, setOpen, ref } = usePopover();
  if (!user) return null;
  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen(!open)} className="flex items-center gap-2 rounded-lg p-1 hover:bg-bg">
        <Avatar name={user.name} size="sm" />
      </button>
      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-48 rounded-xl border border-line bg-white p-1 shadow-pop">
          <div className="px-3 py-2 border-b border-line">
            <p className="text-sm font-semibold text-ink truncate">{user.name}</p>
            <p className="text-xs text-muted truncate">{user.email}</p>
          </div>
          <Link href="/settings" onClick={() => setOpen(false)} className="mt-1 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink hover:bg-bg">
            <Settings className="size-4" /> Settings
          </Link>
          <button type="button" onClick={() => logout()} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-rose-600 hover:bg-rose-50">
            <LogOut className="size-4" /> Log out
          </button>
        </div>
      )}
    </div>
  );
}

function BottomNav({ onMore }: { onMore: () => void }) {
  const { user } = useAuth();
  const pathname = usePathname();
  if (!user) return null;
  const items = BOTTOM_NAV[user.role].map((href) => allItems.find((i) => i.href === href)!).filter(Boolean);
  return (
    <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-line bg-white pb-safe lg:hidden">
      <ul className="flex justify-around">
        {items.map((i) => {
          const active = pathname === i.href;
          return (
            <li key={i.href}>
              <Link href={i.href} className={cx('flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium', active ? 'text-brand-700' : 'text-muted')}>
                <i.icon className="size-5" />
                {i.label}
              </Link>
            </li>
          );
        })}
        <li>
          <button type="button" onClick={onMore} className="flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted">
            <Menu className="size-5" />
            More
          </button>
        </li>
      </ul>
    </nav>
  );
}

function ShellFrame({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { child, children: kids, loading } = useChild();
  const [logOpen, setLogOpen] = useState(false);
  const [editing, setEditing] = useState<Episode | null>(null);
  const [sosOpen, setSosOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => setMoreOpen(false), [pathname]);

  useEffect(() => {
    if (!loading && user?.role === 'parent' && kids.length === 0 && pathname !== '/children/new' && pathname !== '/settings' && pathname !== '/learn' && !pathname.startsWith('/learn')) router.replace('/children/new');
  }, [loading, user, kids.length, pathname, router]);

  const logEpisode = useCallback((ep?: Episode | null) => { setEditing(ep || null); setLogOpen(true); }, []);
  const actions = useMemo(() => ({ logEpisode, openSos: () => setSosOpen(true) }), [logEpisode]);

  return (
    <ShellContext.Provider value={actions}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:shadow-pop">Skip to content</a>
      <div className="flex min-h-dvh">
        <aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-white px-3 py-5 lg:flex">
          <Link href={user?.role === 'therapist' ? '/caseload' : '/dashboard'} className="mb-6 flex items-center gap-2.5 px-3">
            <Image src="/neuroai-mark.png" alt="" width={36} height={34} className="h-9 w-auto" priority />
            <span className="text-lg font-bold tracking-tight text-ink">Neuro<span className="text-brand-600">AI</span></span>
          </Link>
          <div className="flex-1 overflow-y-auto pr-1"><NavLinks /></div>
          <p className="mt-4 px-3 text-[11px] leading-relaxed text-muted">NeuroAI supports care; it does not replace professional advice.</p>
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="no-print sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
            <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:px-5">
              <Link href="/dashboard" className="mr-1 lg:hidden" aria-label="NeuroAI home"><Image src="/neuroai-mark.png" alt="" width={32} height={30} className="h-8 w-auto" /></Link>
              <ChildSwitcher />
              <span className="flex-1" />
              {child ? (
                <>
                  <Button size="sm" icon={Plus} onClick={() => logEpisode()} className="hidden sm:inline-flex">Log episode</Button>
                  <Button size="sm" variant="soft" icon={Plus} onClick={() => logEpisode()} className="sm:hidden" aria-label="Log episode">Log</Button>
                  <button type="button" onClick={() => setSosOpen(true)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-sm font-bold text-white shadow-sm hover:bg-rose-700"><ShieldAlert className="size-4" />SOS</button>
                </>
              ) : null}
              <NotificationBell />
              <UserMenu />
            </div>
          </header>
          <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-3 pb-28 pt-6 sm:px-5 lg:pb-12">{children}</main>
        </div>
      </div>
      <BottomNav onMore={() => setMoreOpen(true)} />
      {moreOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMoreOpen(false)} aria-hidden />
          <div className="absolute inset-x-0 bottom-0 max-h-[85dvh] animate-slide-up overflow-y-auto rounded-t-3xl bg-white p-5 pb-10 shadow-pop" role="dialog" aria-label="All sections">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-base font-semibold">All sections</span>
              <button type="button" onClick={() => setMoreOpen(false)} aria-label="Close" className="inline-flex size-10 items-center justify-center rounded-xl hover:bg-brand-50"><X className="size-5" /></button>
            </div>
            <NavLinks onNavigate={() => setMoreOpen(false)} />
            <Link href="/settings" className="mt-4 flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-ink-2 hover:bg-brand-50"><Settings className="size-[18px]" />Settings</Link>
          </div>
        </div>
      ) : null}
      {child ? <EpisodeForm open={logOpen} onClose={() => setLogOpen(false)} childId={child._id} childName={child.name} episode={editing} /> : null}
      <SosSheet open={sosOpen} onClose={() => setSosOpen(false)} childId={child?._id || null} />
    </ShellContext.Provider>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (ready && !user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, user, router, pathname]);
  if (!ready || !user) return <div className="flex min-h-dvh items-center justify-center"><Spinner label="Opening NeuroAI" /></div>;
  return <ChildProvider><ShellFrame>{children}</ShellFrame></ChildProvider>;
}

/** Wrap pages that need an active child. */
export function RequireChild({ children }: { children: React.ReactNode }) {
  const { child, loading, error } = useChild();
  const { user } = useAuth();
  const { mutate } = useSWRConfig();
  if (loading) return <div className="py-20 text-center"><Spinner /></div>;
  if (error) return <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">Could not load your children.<button className="font-semibold underline" onClick={() => mutate('/api/children')}>Try again</button></div>;
  if (!child) {
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-xl font-bold text-ink">{user?.role === 'therapist' ? 'No children on your caseload yet' : 'Add your child to get started'}</h1>
        <p className="mt-2 text-sm text-muted">{user?.role === 'therapist' ? 'When a parent adds you to their child\'s care team (using your email address), the child appears here.' : 'NeuroAI keeps everything about your child in one calm place.'}</p>
        {user?.role === 'parent' ? <div className="mt-5"><Link href="/children/new" className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700"><Plus className="size-4" />Add your child</Link></div> : null}
      </div>
    );
  }
  return <>{children}</>;
}
