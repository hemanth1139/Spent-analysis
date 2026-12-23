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
      className="flex flex-wrap items-center justify-between gap-2 border-b border-cashback/40 bg-cashback/15 px-4 py-2 text-xs text-cashback sm:px-6"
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
          className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-fg transition-colors duration-150 hover:bg-accent-hover motion-reduce:transition-none"
        >
          <RefreshCw className="h-3 w-3" />
          Retry
        </button>
      )}
    </div>
  );
}
