import type { User } from './types';

export const API_URL = process.env.NEXT_PUBLIC_API_URL || '/api';

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'ApiError';
  }
}

export function readSession(): { token: string; user: User } | null {
  try {
    const raw = window.localStorage.getItem('neuroai.session');
    return raw ? (JSON.parse(raw) as { token: string; user: User }) : null;
  } catch { return null; }
}

export function writeSession(session: { token: string; user: User } | null) {
  try {
    if (session) window.localStorage.setItem('neuroai.session', JSON.stringify(session));
    else window.localStorage.removeItem('neuroai.session');
  } catch { /* private mode */ }
}

type Listener = () => void;
const unauthorizedListeners = new Set<Listener>();
export const onUnauthorized = (fn: Listener) => { unauthorizedListeners.add(fn); return () => { unauthorizedListeners.delete(fn); }; };

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  const token = readSession()?.token;
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let res: Response;
  try {
    const base = API_URL.replace(/\/+$/, '');
    const suffix = base.endsWith('/api') ? path.replace(/^\/api(?=\/|$)/, '') : path;
    res = await fetch(`${base}${suffix}`, { ...init, headers });
  } catch {
    throw new ApiError(0, 'Cannot reach the NeuroAI server. Check your connection and try again.');
  }
  if (res.status === 401 && !path.startsWith('/api/auth/login') && !path.startsWith('/api/auth/register')) {
    unauthorizedListeners.forEach((fn) => fn());
  }
  return res;
}

export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await request(path, init);
  const text = await res.text();
  let data: unknown = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const msg = (data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string')
      ? (data as { error: string }).error
      : `Request failed (${res.status})`;
    throw new ApiError(res.status, msg);
  }
  return data as T;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body)
});

export const post = <T = unknown>(path: string, body?: unknown) => api<T>(path, json('POST', body ?? {}));
export const put = <T = unknown>(path: string, body?: unknown) => api<T>(path, json('PUT', body ?? {}));
export const patch = <T = unknown>(path: string, body?: unknown) => api<T>(path, json('PATCH', body ?? {}));
export const del = <T = unknown>(path: string, body?: unknown) => api<T>(path, json('DELETE', body));
export const upload = <T = unknown>(path: string, form: FormData) => api<T>(path, { method: 'POST', body: form });

/** SWR fetcher */
export const fetcher = <T,>(path: string) => api<T>(path);

function filenameFrom(res: Response, fallback: string) {
  const cd = res.headers.get('Content-Disposition') || '';
  const m = cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  return m ? decodeURIComponent(m[1]) : fallback;
}

/** Download a protected file (PDF, CSV, JSON) through the Authorization header. */
export async function download(path: string, fallbackName: string) {
  const res = await request(path);
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try { msg = (await res.json()).error || msg; } catch { /* not json */ }
    throw new ApiError(res.status, msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filenameFrom(res, fallbackName);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Open a protected file (PDF / image) in a new tab. */
export async function openFile(path: string) {
  const win = window.open('', '_blank');
  try {
    const res = await request(path);
    if (!res.ok) throw new ApiError(res.status, `Could not open the file (${res.status})`);
    const url = URL.createObjectURL(await res.blob());
    if (win) win.location.href = url; else window.location.assign(url);
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
    win?.close();
    throw e;
  }
}

export const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');
