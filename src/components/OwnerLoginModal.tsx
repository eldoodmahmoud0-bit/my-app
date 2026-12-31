import { useEffect } from 'react';
import { ShieldCheck, LogIn, X } from 'lucide-react';
import { DEFAULT_LOGO_URL } from '../services/siteSettingsStore';

interface OwnerLoginModalProps {
  logoUrl?: string;
  isSigningIn: boolean;
  onGoogleSignIn: () => void;
  onClose: () => void;
}

export function OwnerLoginModal({
  logoUrl,
  isSigningIn,
  onGoogleSignIn,
  onClose,
}: OwnerLoginModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSigningIn) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isSigningIn, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="صفحة دخول المالك"
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-canvas/90 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSigningIn) onClose();
      }}
    >
      <div className="animate-scale-in relative w-full max-w-md overflow-hidden rounded-2xl border border-border-strong bg-surface p-6 text-center shadow-2xl sm:p-8">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[4px] bg-gradient-to-l from-brand-red via-accent to-brand-red"
        />

        <button
          type="button"
          onClick={onClose}
          disabled={isSigningIn}
          aria-label="إغلاق صفحة الدخول"
          className="absolute top-4 left-4 flex h-8 w-8 items-center justify-center rounded-lg border border-border-subtle text-ink-muted transition-colors hover:border-brand-red/60 hover:text-white disabled:opacity-50 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="mx-auto mb-4 flex items-center justify-center gap-3">
          <img
            src={logoUrl || DEFAULT_LOGO_URL}
            alt="شعار x مترجم"
            className="h-12 w-12 rounded-xl object-cover ring-1 ring-border-strong"
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-soft text-accent-hover">
            <ShieldCheck className="h-7 w-7" aria-hidden="true" />
          </div>
        </div>

        <span className="inline-flex items-center rounded bg-accent px-2.5 py-0.5 text-xs font-bold text-white">
          لوحة الإدارة · x مترجم
        </span>

        <h2 className="mt-3 font-display text-2xl font-extrabold text-white">
          صفحة دخول المالك
        </h2>

        <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">
          الدخول إلى لوحة الإدارة (رفع الملفات، إدارة الإعلانات، وتغيير اللوجو) محمي بحساب Google الموثّق للمالك لمنع أي شخص من تعديل أو حذف المحتوى.
        </p>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            disabled={isSigningIn}
            onClick={onGoogleSignIn}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-brand-red to-accent px-5 py-3 text-sm font-bold text-white shadow-lg transition-opacity hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {isSigningIn ? 'جارٍ تسجيل الدخول...' : 'تسجيل الدخول بحساب Google المالك'}
            </span>
          </button>

          <button
            type="button"
            disabled={isSigningIn}
            onClick={onClose}
            className="inline-flex min-h-[42px] w-full items-center justify-center rounded-xl border border-border-strong bg-canvas/70 px-5 py-2.5 text-sm font-semibold text-ink-muted transition-colors hover:border-ink-subtle hover:text-white disabled:opacity-50 cursor-pointer"
          >
            العودة إلى المعرض
          </button>
        </div>
      </div>
    </div>
  );
}
