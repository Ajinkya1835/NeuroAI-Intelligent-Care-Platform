'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import useSWR from 'swr';
import { fetcher } from './api';
import type { ChildSummary } from './types';

const KEY = 'neuroai.activeChild';

interface ChildState {
  children: ChildSummary[];
  child: ChildSummary | null;
  childId: string | null;
  loading: boolean;
  error: Error | undefined;
  setChildId: (id: string) => void;
  refresh: () => Promise<unknown>;
}

const ChildContext = createContext<ChildState | null>(null);

export function ChildProvider({ children: kids }: { children: React.ReactNode }) {
  const { data, error, isLoading, mutate } = useSWR<ChildSummary[]>('/api/children', fetcher, { revalidateOnFocus: true });
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    try { setSelected(window.localStorage.getItem(KEY)); } catch { /* ignore */ }
  }, []);

  const list = useMemo(() => data || [], [data]);
  const child = useMemo(() => list.find((c) => c._id === selected) || list[0] || null, [list, selected]);

  const setChildId = useCallback((id: string) => {
    setSelected(id);
    try { window.localStorage.setItem(KEY, id); } catch { /* ignore */ }
  }, []);

  const value = useMemo(() => ({
    children: list,
    child,
    childId: child?._id || null,
    loading: isLoading,
    error,
    setChildId,
    refresh: mutate
  }), [list, child, isLoading, error, setChildId, mutate]);

  return <ChildContext.Provider value={value}>{kids}</ChildContext.Provider>;
}

export function useChild() {
  const ctx = useContext(ChildContext);
  if (!ctx) throw new Error('useChild must be used inside <ChildProvider>');
  return ctx;
}
