'use client';
import { SWRConfig } from 'swr';
import { AuthProvider } from '@/lib/auth';
import { fetcher } from '@/lib/api';
import { OverlayProvider } from '@/components/ui/overlay';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SWRConfig value={{ fetcher, revalidateOnFocus: true, shouldRetryOnError: (err: { status?: number }) => !err?.status || err.status >= 500, errorRetryCount: 2 }}>
      <AuthProvider>
        <OverlayProvider>{children}</OverlayProvider>
      </AuthProvider>
    </SWRConfig>
  );
}
