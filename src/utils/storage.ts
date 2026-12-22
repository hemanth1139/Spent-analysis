import {
  DEFAULT_CATEGORIES,
  DEFAULT_INVESTMENTS,
  DEFAULT_SETTINGS,
  UNCATEGORIZED_CATEGORY,
  ensureCategoryStructure,
} from '../data/defaults';
import type {
  AppBackupData,
  AppSettings,
  CategoryDef,
  InvestmentHolding,
  ThemePreference,
  Transaction,
} from '../types';

const KEYS = {
  TRANSACTIONS: 'kotak-ledger-transactions',
  CATEGORIES: 'kotak-ledger-categories',
  SETTINGS: 'kotak-ledger-settings',
  THEME: 'kotak-ledger-theme',
} as const;

const LEGACY_KEYS = [
  'kotak-ledger-rules',
  'kotak-ledger-import-history',
  'kotak-ledger-pending-import',
  'kotak-ledger-csv-presets',
  'kotak-ledger-transfers-migration-v1',
  'kotak-ledger-ids-v2-migration-v1',
];

function hasLocalStorage(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage !== null;
  } catch {
    return false;
  }
}

function safeRead<T>(key: string, fallback: T): T {
  if (!hasLocalStorage()) return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  if (!hasLocalStorage()) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    console.error('Failed to persist to localStorage:', err);
  }
}

function safeRemove(key: string): void {
  if (!hasLocalStorage()) return;
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore storage errors
  }
}

export function loadTransactions(): Transaction[] {
  const data = safeRead<Transaction[]>(KEYS.TRANSACTIONS, []);
  return Array.isArray(data) ? data : [];
}

export function saveTransactions(transactions: Transaction[]): void {
  safeWrite(KEYS.TRANSACTIONS, transactions);
}

export function loadCategories(): CategoryDef[] {
  const data = safeRead<CategoryDef[] | null>(KEYS.CATEGORIES, null);
  let result: CategoryDef[];
  if (!Array.isArray(data) || data.length === 0) {
    result = DEFAULT_CATEGORIES;
  } else {
    const hasUncategorized = data.some((c) => c.name === UNCATEGORIZED_CATEGORY);
    result = hasUncategorized
      ? data
      : [
          ...data,
          {
            id: 'cat-uncategorized',
            name: UNCATEGORIZED_CATEGORY,
            color: '#8f8574',
            isSystem: true,
          },
        ];
  }
  const migrated = ensureCategoryStructure(result);
  if (JSON.stringify(migrated) !== JSON.stringify(result)) {
    safeWrite(KEYS.CATEGORIES, migrated);
  }
  return migrated;
}

export function saveCategories(categories: CategoryDef[]): void {
  safeWrite(KEYS.CATEGORIES, categories);
}

function resolveThemeFromPreference(
  preference: ThemePreference,
  fallbackTheme: 'light' | 'dark'
): 'light' | 'dark' {
  if (preference === 'dark' || preference === 'light') {
    return preference;
  }
  try {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
    return 'light';
  } catch {
    return fallbackTheme;
  }
}

export function loadSettings(): AppSettings {
  const saved = safeRead<Partial<AppSettings>>(KEYS.SETTINGS, {});
  let rawTheme: string | null = null;
  try {
    if (hasLocalStorage()) {
      rawTheme = localStorage.getItem(KEYS.THEME);
    }
  } catch {
    // ignore
  }

  let themePreference: ThemePreference = DEFAULT_SETTINGS.themePreference ?? 'system';
  if (
    saved.themePreference === 'system' ||
    saved.themePreference === 'light' ||
    saved.themePreference === 'dark'
  ) {
    themePreference = saved.themePreference;
  } else if (rawTheme === 'dark' || rawTheme === 'light') {
    themePreference = rawTheme;
  } else if (saved.theme === 'dark' || saved.theme === 'light') {
    themePreference = saved.theme;
  }

  const theme = resolveThemeFromPreference(
    themePreference,
    DEFAULT_SETTINGS.theme
  );

  return {
    theme,
    themePreference,
    lastBackupAt:
      typeof saved.lastBackupAt === 'string' ? saved.lastBackupAt : undefined,
    includeWealthInSpent: saved.includeWealthInSpent === true,
  };
}

export function saveSettings(settings: AppSettings): void {
  safeWrite(KEYS.SETTINGS, settings);
  if (hasLocalStorage()) {
    try {
      localStorage.setItem(KEYS.THEME, settings.theme);
    } catch {
      // ignore
    }
  }
}

export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportBackupJSON(
  payload: Omit<AppBackupData, 'version' | 'exportedAt'>
): string {
  const exportedAt = new Date().toISOString();
  const backup: AppBackupData = {
    version: 2,
    exportedAt,
    ...payload,
    settings: payload.settings
      ? { ...payload.settings, lastBackupAt: exportedAt }
      : { lastBackupAt: exportedAt },
  };
  const dateStamp = exportedAt.slice(0, 10);
  downloadFile(
    JSON.stringify(backup, null, 2),
    `rupeelog-backup-${dateStamp}.json`,
    'application/json'
  );
  // Persist lastBackupAt without clobbering other settings
  const currentSettings = loadSettings();
  saveSettings({ ...currentSettings, lastBackupAt: exportedAt });
  return exportedAt;
}

export function loadInvestments(): InvestmentHolding[] {
  const raw = safeRead<InvestmentHolding[] | null>('kotak-ledger-investments-v1', null);
  return Array.isArray(raw) ? raw : DEFAULT_INVESTMENTS;
}

export function saveInvestments(investments: InvestmentHolding[]): void {
  safeWrite('kotak-ledger-investments-v1', investments);
}

export function clearAllStoredData(): void {
  Object.values(KEYS).forEach((key) => {
    safeRemove(key);
  });
  LEGACY_KEYS.forEach((key) => {
    safeRemove(key);
  });
  safeRemove('kotak-ledger-investments-v1');
}
