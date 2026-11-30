import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <p className="text-sm font-semibold uppercase tracking-wide text-brand-600">404</p>
      <h1 className="mt-2 text-2xl font-bold text-ink">This page does not exist</h1>
      <p className="mt-2 max-w-sm text-sm text-muted">The link may be old, or the page has moved.</p>
      <Link href="/" className="mt-6 inline-flex h-11 items-center rounded-xl bg-brand-600 px-5 text-sm font-semibold text-white hover:bg-brand-700">Go to NeuroAI</Link>
    </div>
  );
}
