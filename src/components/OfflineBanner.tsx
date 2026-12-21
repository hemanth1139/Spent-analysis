import { RefreshCw, WifiOff } from 'lucide-react';

interface OfflineBannerProps {
  isOnline: boolean;
  syncError?: string | null;
  onRetry?: () => void;
}

export function OfflineBanner({ isOnline, syncError, onRetry }: OfflineBannerProps) {
  if (isOnline && !syncError) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-300 bg-[#FEF3C7] px-4 py-2 text-xs text-[#92400E] sm:px-6 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0" />
        <span>
          {!isOnline ? (
            <>
              <strong>You are offline.</strong> Cloud sync with Neon Postgres is paused —
              reconnect to view or save changes across your phone and laptop.
            </>
          ) : (
            <>
              <strong>Sync error:</strong> {syncError}
            </>
          )}
        </span>
      </div>
      {isOnline && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 rounded-md bg-amber-700 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-amber-800"
        >
          <RefreshCw className="h-3 w-3" />
          Retry
        </button>
      )}
    </div>
  );
}
