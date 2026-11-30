'use client';
import useSWR, { type SWRConfiguration } from 'swr';
import { fetcher } from './api';
import { useChild } from './child';

/** GET an API path with SWR (pass null to skip). Keeps the previous data while refetching. */
export function useApi<T>(path: string | null, config?: SWRConfiguration<T>) {
  return useSWR<T>(path, fetcher, { keepPreviousData: true, ...config });
}

/** GET /api/children/:activeChild{subpath}. `subpath` starts with "/" or "?" (or is ""). */
export function useChildApi<T>(subpath: string | null, config?: SWRConfiguration<T>) {
  const { childId } = useChild();
  return useApi<T>(childId && subpath !== null ? `/api/children/${childId}${subpath}` : null, config);
}

/** Refresh when the tab is visible, at a gentle interval (no polling in background tabs). */
export const LIVE: SWRConfiguration = { refreshInterval: 60_000, refreshWhenHidden: false, revalidateOnFocus: true };
