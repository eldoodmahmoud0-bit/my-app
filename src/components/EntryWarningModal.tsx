import { useState } from 'react';
import { ShieldAlert, Check, LogOut } from 'lucide-react';
import { DEFAULT_LOGO_URL } from '../services/siteSettingsStore';

interface EntryWarningModalProps {
  logoUrl?: string;
  onAccept: () => void;
}

export function EntryWarningModal({ logoUrl, onAccept }: EntryWarningModalProps) {
  const [declined, setDeclined] = useState(false);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تحذير دخول الموقع"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-canvas/95 p-4 backdrop-blur-md"
    >
      <div className="animate-scale-in relative w-full max-w-md overflow-hidden rounded-2xl border border-brand-red/50 bg-surface p-6 text-center shadow-2xl sm:p-8">
        {/* Top red-to-blue accent bar */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[4px] bg-gradient-to-l from-brand-red via-accent to-brand-red"
        />

        <div className="mx-auto mb-4 flex items-center justify-center gap-3">
          <img
            src={logoUrl || DEFAULT_LOGO_URL}
            alt="شعار x مترجم"
            className="h-12 w-12 rounded-xl object-cover ring-1 ring-border-strong"
          />
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-red/15 text-brand-red-hover">
            <ShieldAlert className="h-7 w-7" aria-hidden="true" />
          </div>
        </div>

        <span className="inline-flex items-center rounded bg-brand-red px-2.5 py-0.5 text-xs font-extrabold text-white">
          تحذير · +18
        </span>

        {declined ? (
          <>
            <h1 className="mt-3 font-display text-2xl font-extrabold text-white">
              لا يمكنك الدخول
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">
              هذا المحتوى مخصص لمن هم فوق 18 سنة فقط. يمكنك إغلاق هذه الصفحة الآن.
            </p>
            <button
              type="button"
              onClick={() => setDeclined(false)}
              className="mt-6 inline-flex min-h-[42px] w-full items-center justify-center rounded-xl border border-border-strong bg-surface-elevated px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-accent hover:bg-surface-hover cursor-pointer"
            >
              العودة إلى صفحة التحذير
            </button>
          </>
        ) : (
          <>
            <h1 className="mt-3 font-display text-2xl font-extrabold text-white">
              تحذير قبل الدخول
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted sm:text-base">
              هذا الموقع يحتوي على فيديوهات وصور مخصصة للبالغين فوق 18 سنة فقط، ولا يمكن لمن هم تحت 18 سنة المشاهدة.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onAccept}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-brand-red to-accent px-5 py-3 text-sm font-bold text-white shadow-lg transition-opacity hover:opacity-95 cursor-pointer"
              >
                <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>أؤكد أنني فوق 18 سنة — دخول</span>
              </button>
              <button
                type="button"
                onClick={() => setDeclined(true)}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-border-strong bg-canvas/70 px-5 py-2.5 text-sm font-semibold text-ink-muted transition-colors hover:border-brand-red/60 hover:text-white cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>أنا تحت 18 سنة — خروج</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
