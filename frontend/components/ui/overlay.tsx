'use client';
// Modal dialog, confirm dialog and toasts.
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { Button, cx } from './core';

export function Modal({ open, onClose, title, description, children, footer, size = 'md', dismissable = true }: {
  open: boolean; onClose: () => void; title: React.ReactNode; description?: React.ReactNode; children: React.ReactNode;
  footer?: React.ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl'; dismissable?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => {
      const first = panel.current?.querySelector<HTMLElement>('[data-autofocus], input, textarea, select, button:not([aria-label="Close"])');
      (first || panel.current)?.focus();
    }, 20);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissable) onClose();
      if (e.key === 'Tab' && panel.current) {
        const els = [...panel.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])')];
        if (!els.length) return;
        const first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { clearTimeout(t); document.removeEventListener('keydown', onKey); document.body.style.overflow = overflow; prev?.focus?.(); };
  }, [open, onClose, dismissable]);
  if (!open || !mounted) return null;
  const width = { sm: 'sm:max-w-md', md: 'sm:max-w-lg', lg: 'sm:max-w-2xl', xl: 'sm:max-w-4xl' }[size];
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 animate-fade-in bg-ink/40 backdrop-blur-[2px]" onClick={dismissable ? onClose : undefined} aria-hidden />
      <div ref={panel} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined} tabIndex={-1}
        className={cx('relative flex max-h-[92dvh] w-full animate-slide-up flex-col rounded-t-3xl bg-white shadow-pop focus:outline-none sm:rounded-3xl', width)}>
        <div className="flex items-start justify-between gap-4 border-b border-line-soft px-5 pb-4 pt-5 sm:px-6">
          <div>
            <h2 className="text-lg font-semibold text-ink">{title}</h2>
            {description ? <p className="mt-0.5 text-sm text-muted">{description}</p> : null}
          </div>
          {dismissable ? <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 inline-flex size-10 items-center justify-center rounded-xl text-muted hover:bg-brand-50 hover:text-ink"><X className="size-5" /></button> : null}
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-line-soft px-5 py-4 sm:px-6">{footer}</div> : null}
      </div>
    </div>,
    document.body
  );
}

// ---------- confirm ----------
interface ConfirmOptions { title: string; body?: React.ReactNode; confirmLabel?: string; danger?: boolean }
const ConfirmContext = createContext<(o: ConfirmOptions) => Promise<boolean>>(async () => false);
export const useConfirm = () => useContext(ConfirmContext);

// ---------- toasts ----------
type ToastTone = 'good' | 'bad' | 'info';
interface Toast { id: number; text: string; tone: ToastTone }
const ToastContext = createContext<(text: string, tone?: ToastTone) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function OverlayProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirm, setConfirm] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);

  const toast = useCallback((text: string, tone: ToastTone = 'good') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), tone === 'bad' ? 6000 : 3500);
  }, []);
  const ask = useCallback((o: ConfirmOptions) => new Promise<boolean>((resolve) => setConfirm({ ...o, resolve })), []);
  const close = (v: boolean) => { confirm?.resolve(v); setConfirm(null); };

  return (
    <ToastContext.Provider value={toast}>
      <ConfirmContext.Provider value={ask}>
        {children}
        <Modal open={!!confirm} onClose={() => close(false)} title={confirm?.title || ''} size="sm"
          footer={<><Button variant="secondary" onClick={() => close(false)}>Cancel</Button><Button variant={confirm?.danger ? 'danger' : 'primary'} onClick={() => close(true)} data-autofocus>{confirm?.confirmLabel || 'Confirm'}</Button></>}>
          <div className="text-sm text-ink-2">{confirm?.body}</div>
        </Modal>
        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 lg:bottom-6">
          {toasts.map((t) => {
            const Icon = t.tone === 'good' ? CheckCircle2 : t.tone === 'bad' ? AlertTriangle : Info;
            return (
              <div key={t.id} role={t.tone === 'bad' ? 'alert' : 'status'} className={cx('pointer-events-auto flex max-w-md animate-slide-up items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium text-white shadow-pop', t.tone === 'bad' ? 'bg-rose-700' : t.tone === 'info' ? 'bg-ink' : 'bg-brand-700')}>
                <Icon className="size-4 shrink-0" aria-hidden />{t.text}
              </div>
            );
          })}
        </div>
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}
