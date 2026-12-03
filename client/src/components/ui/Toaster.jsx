import { useEffect } from 'react';
import { TOAST_MS, useToastStore } from '../../store/toastStore.js';
import { cn } from '../../utils/cn.js';

const DOT = { ok: 'bg-ok', bad: 'bg-bad', neutral: 'bg-accent' };

function ToastItem({ toast }) {
  const dismiss = useToastStore((state) => state.dismiss);

  useEffect(() => {
    const timer = setTimeout(() => dismiss(toast.id), TOAST_MS[toast.tone] ?? TOAST_MS.neutral);
    return () => clearTimeout(timer);
  }, [toast.id, toast.tone, dismiss]);

  return (
    <div
      role={toast.tone === 'bad' ? 'alert' : 'status'}
      className="pointer-events-auto flex w-full max-w-sm animate-fade-in items-start gap-3 rounded-xl border border-line bg-panel px-4 py-3 text-sm shadow-lg"
    >
      <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', DOT[toast.tone] ?? DOT.neutral)} />
      <p className="min-w-0 flex-1 break-words">{toast.message}</p>
      <button
        type="button"
        onClick={() => dismiss(toast.id)}
        aria-label="Dismiss message"
        className="-mr-1 shrink-0 rounded px-1 text-muted hover:text-ink"
      >
        ×
      </button>
    </div>
  );
}

export function Toaster() {
  const toasts = useToastStore((state) => state.toasts);
  if (!toasts.length) return null;

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:right-4">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
}
