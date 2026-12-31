import { RotateCcw, X } from 'lucide-react';

export interface ToastState {
  id: number;
  message: string;
  tone?: 'neutral' | 'error';
  onUndo?: () => void;
}

interface ToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  if (!toast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="animate-toast fixed bottom-5 left-1/2 z-[70] flex w-[calc(100%-2rem)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-border-strong bg-surface-elevated px-4 py-3 text-sm text-ink shadow-2xl"
    >
      <span className={toast.tone === 'error' ? 'text-[#ff9494]' : 'text-ink'}>
        {toast.message}
      </span>

      <div className="flex items-center gap-1.5 shrink-0">
        {toast.onUndo && (
          <button
            type="button"
            onClick={() => {
              toast.onUndo?.();
              onDismiss();
            }}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-md bg-accent px-3 py-1 text-xs font-semibold text-white transition-colors hover:bg-accent-hover cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>تراجع</span>
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="إغلاق الإشعار"
          className="flex h-8 w-8 items-center justify-center rounded-md text-ink-subtle transition-colors hover:bg-white/10 hover:text-ink cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
