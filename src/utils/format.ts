export type NumberFormatLocale = 'en-IN' | 'en-US';

const NUMBER_FORMAT_KEY = 'rupeelog-number-format';

function getActiveLocale(): NumberFormatLocale {
  try {
    const raw = localStorage.getItem(NUMBER_FORMAT_KEY);
    if (raw === 'en-US' || raw === 'en-IN') return raw;
  } catch {
    // ignore storage errors
  }
  return 'en-IN';
}

export function setNumberFormatLocale(locale: NumberFormatLocale): void {
  try {
    localStorage.setItem(NUMBER_FORMAT_KEY, locale);
  } catch {
    // ignore storage errors
  }
}

const formatters: Record<NumberFormatLocale, { full: Intl.NumberFormat; compact: Intl.NumberFormat }> = {
  'en-IN': {
    full: new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    compact: new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }),
  },
  'en-US': {
    full: new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    compact: new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }),
  },
};

export function formatINR(
  amount: number,
  options?: { showSign?: boolean; noDecimals?: boolean }
): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = getActiveLocale();
  const fmt = options?.noDecimals ? formatters[locale].compact : formatters[locale].full;
  const formatted = fmt.format(Math.abs(safe));

  if (safe < 0) {
    return `-${formatted}`;
  }
  if (options?.showSign && safe > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

export function formatINRShort(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 10000000) {
    return `${sign}₹${(abs / 10000000).toFixed(2)}Cr`;
  }
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(2)}L`;
  }
  if (abs >= 1000) {
    return `${sign}₹${(abs / 1000).toFixed(1)}k`;
  }
  return `${sign}₹${abs.toFixed(0)}`;
}

export function formatDateDisplay(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatMonthLabel(monthKey: string): string {
  if (monthKey === 'ALL') return 'All Time';
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatMonthShort(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  return date.toLocaleDateString('en-IN', {
    month: 'short',
    year: '2-digit',
  });
}

export function getPreviousMonthKey(monthKey: string, offset = 1): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 1 - offset, 1);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateId(prefix = 'id'): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
