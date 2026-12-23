import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const variantConfig = {
  success: {
    icon: CheckCircle2,
    classes: 'border-primary/40 text-fg',
    iconColor: 'text-primary',
  },
  info: {
    icon: Info,
    classes: 'border-border text-fg',
    iconColor: 'text-fg-muted',
  },
  warning: {
    icon: AlertTriangle,
    classes: 'border-accent-bar text-fg',
    iconColor: 'text-invest',
  },
  error: {
    icon: XCircle,
    classes: 'border-error/40 text-fg',
    iconColor: 'text-error',
  },
};

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-3 top-18 z-50 flex flex-col gap-2 md:inset-x-auto md:top-auto md:right-4 md:bottom-4 md:w-full md:max-w-sm"
    >
      {toasts.map((toast) => {
        const cfg = variantConfig[toast.variant];
        const Icon = cfg.icon;
        return (
          <div
            key={toast.id}
            className={`card-flat animate-toast pointer-events-auto flex items-start gap-3 p-3.5 ${cfg.classes}`}
          >
            <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${cfg.iconColor}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold leading-snug">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs text-fg-muted">
                  {toast.description}
                </p>
              )}
            </div>
            {toast.actionLabel && toast.onAction && (
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss(toast.id);
                }}
                className="shrink-0 rounded-lg border border-border bg-bg px-2.5 py-1 text-xs font-semibold text-primary transition-colors duration-150 hover:border-input-border motion-reduce:transition-none"
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-lg p-1 text-fg-muted transition-colors duration-150 hover:bg-bg hover:text-fg motion-reduce:transition-none"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
