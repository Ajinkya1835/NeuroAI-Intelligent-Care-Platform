'use client';
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { post, readSession, writeSession, API_URL } from './api';

// --- Types ---
export type SessionUser = { id: string; name: string; email: string; role: 'parent' | 'therapist'; };
export type Session = { user: SessionUser; token: string };

// Export API for page.tsx compatibility
export const API = API_URL;

// --- Context for useAuth (used by login page) ---
type AuthContextType = {
  user: SessionUser | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  loading: boolean;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    const session = readSession();
    if (session && session.user) {
      setUser(session.user);
    }
    setLoading(false);
  }, []);

  const login = async (email: string, password: string) => {
    try {
      // Call the backend login endpoint
      const response = await post<Session>('/api/auth/login', { email, password });
      writeSession(response);
      setUser(response.user);
      router.push('/');
    } catch (error) {
      console.error('Login failed', error);
      throw error;
    }
  };

  const logoutAction = () => {
    writeSession(null);
    setUser(null);
    router.push('/login');
  };

  return (
    <AuthContext.Provider value={{ user, login, logout: logoutAction, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

// --- Standalone functions (used by page.tsx) ---
export function getSession(): Session | null {
  return readSession();
}

export function saveSession(session: Session | null) {
  writeSession(session);
}

export function logout() {
  writeSession(null);
  if (typeof window !== 'undefined') {
    window.location.href = '/login';
  }
}

export async function authFetch(path: string, init?: RequestInit) {
  const token = readSession()?.token;
  return fetch(API + path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
}