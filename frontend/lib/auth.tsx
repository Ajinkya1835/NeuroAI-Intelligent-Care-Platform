'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, onUnauthorized, post, readSession, writeSession } from './api';
import type { Role, User } from './types';

interface AuthState {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (data: { name: string; email: string; password: string; role: Role; timezone: string }) => Promise<User>;
  setSession: (token: string, user: User) => void;
  updateUser: (user: User) => void;
  logout: (opts?: { everywhere?: boolean }) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const s = readSession();
    if (!s) { setReady(true); return; }
    setUser(s.user);
    setReady(true);
    // Refresh the profile in the background; a 401 clears the session via onUnauthorized.
    api<{ user: User }>('/api/auth/me')
      .then((r) => { writeSession({ token: s.token, user: r.user }); setUser(r.user); })
      .catch(() => {});
  }, []);

  useEffect(() => onUnauthorized(() => {
    writeSession(null);
    setUser(null);
    if (!window.location.pathname.startsWith('/login')) router.replace('/login?expired=1');
  }), [router]);

  const setSession = useCallback((token: string, u: User) => {
    writeSession({ token, user: u });
    setUser(u);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const r = await post<{ token: string; user: User }>('/api/auth/login', { email, password });
    setSession(r.token, r.user);
    return r.user;
  }, [setSession]);

  const register = useCallback(async (data: { name: string; email: string; password: string; role: Role; timezone: string }) => {
    const r = await post<{ token: string; user: User }>('/api/auth/register', data);
    setSession(r.token, r.user);
    return r.user;
  }, [setSession]);

  const updateUser = useCallback((u: User) => {
    const s = readSession();
    if (s) writeSession({ token: s.token, user: u });
    setUser(u);
  }, []);

  const logout = useCallback(async (opts?: { everywhere?: boolean }) => {
    if (opts?.everywhere) {
      try { await post('/api/auth/logout-all'); } catch { /* signing out anyway */ }
    }
    writeSession(null);
    try { window.localStorage.removeItem('neuroai.activeChild'); } catch { /* ignore */ }
    setUser(null);
    router.replace('/login');
  }, [router]);

  const value = useMemo(
    () => ({ user, ready, login, register, setSession, updateUser, logout }),
    [user, ready, login, register, setSession, updateUser, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export const homeFor = (role: Role | undefined) => (role === 'therapist' ? '/caseload' : '/dashboard');
