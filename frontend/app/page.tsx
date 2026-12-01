'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Spinner } from '@/components/ui/core';
import { homeFor, useAuth } from '@/lib/auth';

export default function HomePage() {
  const { user, ready } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    router.replace(user ? homeFor(user.role) : '/login');
  }, [ready, user, router]);

  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Spinner label="Opening NeuroAI" />
    </div>
  );
}
