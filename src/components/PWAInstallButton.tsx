import { useState } from 'react';
import { Download, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3.5 text-sm font-medium text-ink whitespace-nowrap shrink-0 transition-colors hover:border-border-strong hover:bg-surface-hover cursor-pointer"
      >
        <Download className="h-4 w-4 shrink-0 text-accent-hover" aria-hidden="true" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3.5 text-sm font-medium text-ink whitespace-nowrap shrink-0 transition-colors hover:border-border-strong hover:bg-surface-hover cursor-pointer"
        >
          <Download className="h-4 w-4 shrink-0 text-accent-hover" aria-hidden="true" />
          <span>تثبيت على iPhone</span>
        </button>

        {showIOSGuide && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
            className="animate-fade-in fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          >
            <div className="animate-scale-in w-full max-w-sm rounded-2xl border border-border-strong bg-surface p-6 text-right shadow-2xl">
              <div className="flex items-center justify-between gap-2">
                <h3
                  id="ios-install-title"
                  className="font-display text-lg font-bold text-ink"
                >
                  تثبيت المعرض على جهازك
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-subtle hover:bg-surface-elevated hover:text-ink cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                1. اضغط على زر <strong className="text-ink">مشاركة (Share)</strong> في شريط Safari.
                <br />
                2. مرر للأسفل واختر <strong className="text-ink">إضافة إلى الشاشة الرئيسية</strong>.
                <br />
                3. بعد التثبيت يمكنك فتح المعرض ومشاهدة الملفات المحفوظة بدون إنترنت.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[42px] w-full rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-accent-hover cursor-pointer"
              >
                حسنًا
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
