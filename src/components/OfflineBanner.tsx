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
      className="flex flex-wrap items-center justify-between gap-2 border-b border-accent-bar bg-surface px-4 py-2.5 text-xs text-fg sm:px-6"
    >
      <div className="flex items-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0 text-invest" />
        <span>
          {!isOnline ? (
            <>
              <strong>You are offline.</strong> Cloud sync with Neon Postgres is paused —
              reconnect to view or save changes across your phone and laptop.
            </>
          ) : (
            <>
              <strong className="text-error">Sync error:</strong> {syncError}
            </>
          )}
        </span>
      </div>
      {isOnline && onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-fg transition-colors duration-150 hover:bg-primary-hover motion-reduce:transition-none"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      )}
    </div>
  );
}
