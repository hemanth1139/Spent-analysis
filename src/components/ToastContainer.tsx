import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const variantConfig = {
  success: {
    icon: CheckCircle2,
    classes: 'border-income/40 text-fg',
    iconColor: 'text-income',
  },
  info: {
    icon: Info,
    classes: 'border-stocks/40 text-fg',
    iconColor: 'text-stocks',
  },
  warning: {
    icon: AlertTriangle,
    classes: 'border-cashback/40 text-fg',
    iconColor: 'text-cashback',
  },
  error: {
    icon: XCircle,
    classes: 'border-expense/40 text-fg',
    iconColor: 'text-expense',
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
            className={`card-surface animate-toast pointer-events-auto flex items-start gap-3 rounded-xl p-3.5 shadow-lg ${cfg.classes}`}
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
                className="shrink-0 rounded-md border border-border bg-surface-hover px-2 py-1 text-xs font-semibold text-accent transition-colors duration-150 hover:bg-surface-elevated motion-reduce:transition-none"
              >
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="rounded-lg p-1 text-fg-muted transition-colors duration-150 hover:bg-surface-hover hover:text-fg motion-reduce:transition-none"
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
