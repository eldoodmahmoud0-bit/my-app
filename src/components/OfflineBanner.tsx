import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[#52431e] bg-[#211b0d] px-4 py-2 text-center text-xs text-[#f2d282] sm:px-6"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2">
        <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          أنت غير متصل بالإنترنت الآن — يتم عرض الصور والفيديوهات المحفوظة على جهازك.
        </span>
      </div>
    </div>
  );
}
