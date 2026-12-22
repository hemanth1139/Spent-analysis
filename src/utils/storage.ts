import {
  DEFAULT_CATEGORIES,
  DEFAULT_INVESTMENTS,
  DEFAULT_RULES,
  DEFAULT_SETTINGS,
  TRANSFER_STARTER_KEYWORDS,
  UNCATEGORIZED_CATEGORY,
} from '../data/defaults';
import type {
  AppBackupData,
  AppSettings,
  CategoryDef,
  CategoryRule,
  CsvColumnMappingPreset,
  ImportLogEntry,
  InvestmentHolding,
  PendingImportState,
  ThemePreference,
  Transaction,
} from '../types';
function buildDeterministicKotakIdV2(
  refNo: string,
  txDate: string,
  amount: number,
  type: string,
  balance?: number,
  balanceType?: string,
  occurrence = 1
): string {
  const normRef = (refNo || '').trim().toUpperCase();
  const normDate = (txDate || '').trim();
  const normAmt = Number.isFinite(amount) ? amount.toFixed(2) : '0.00';
  const normBal =
    balance !== undefined && Number.isFinite(balance) ? balance.toFixed(2) : 'NOBL';
  const normBalType = (balanceType || '').trim().toUpperCase();
  return `kotak2|${normRef}|${normDate}|${normAmt}|${type}|${normBal}${normBalType}|#${occurrence}`;
}

const KEYS = {
  TRANSACTIONS: 'kotak-ledger-transactions',
  RULES: 'kotak-ledger-rules',
  CATEGORIES: 'kotak-ledger-categories',
  IMPORT_HISTORY: 'kotak-ledger-import-history',
  SETTINGS: 'kotak-ledger-settings',
  THEME: 'kotak-ledger-theme',
  PENDING_IMPORT: 'kotak-ledger-pending-import',
  CSV_PRESETS: 'kotak-ledger-csv-presets',
  TRANSFERS_MIGRATION_MARKER: 'kotak-ledger-transfers-migration-v1',
  IDS_V2_MIGRATION_MARKER: 'kotak-ledger-ids-v2-migration-v1',
} as const;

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

/**
 * Pure, non-destructive migration that upgrades pre-v2 `kotak_csv` transaction IDs
 * to v2 deterministic IDs while preserving `legacyId` and never dropping any row.
 */
export function migrateTransactionsToV2(transactions: Transaction[]): {
  transactions: Transaction[];
  changed: boolean;
} {
  const usedIds = new Set<string>();
  for (const tx of transactions) {
    if (tx.id.startsWith('kotak2|')) {
      usedIds.add(tx.id);
    }
  }

  let changed = false;
  const migrated = transactions.map((tx) => {
    if (tx.source !== 'kotak_csv' || tx.id.startsWith('kotak2|')) {
      return tx;
    }

    const legacyId = tx.legacyId ?? tx.id;
    let occ = 1;
    let v2Id = buildDeterministicKotakIdV2(
      tx.refNo,
      tx.transactionDate || tx.date,
      tx.amount,
      tx.type,
      tx.balance,
      tx.balanceType,
      occ
    );
    while (usedIds.has(v2Id)) {
      occ += 1;
      v2Id = buildDeterministicKotakIdV2(
        tx.refNo,
        tx.transactionDate || tx.date,
        tx.amount,
        tx.type,
        tx.balance,
        tx.balanceType,
        occ
      );
    }

    usedIds.add(v2Id);
    changed = true;
    return {
      ...tx,
      id: v2Id,
      legacyId,
    };
  });

  return { transactions: migrated, changed };
}

/**
 * Idempotent migration upgrading stored `kotak_csv` transactions to v2 IDs.
 * Never deletes or drops any existing transaction.
 */
export function migrateTransactionIdsV2(): void {
  if (!hasLocalStorage()) return;
  try {
    const raw = localStorage.getItem(KEYS.TRANSACTIONS);
    if (!raw) {
      localStorage.setItem(KEYS.IDS_V2_MIGRATION_MARKER, 'done');
      return;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;

    const { transactions, changed } = migrateTransactionsToV2(
      parsed as Transaction[]
    );
    if (changed) {
      safeWrite(KEYS.TRANSACTIONS, transactions);
    }
    localStorage.setItem(KEYS.IDS_V2_MIGRATION_MARKER, 'done');
  } catch {
    // ignore storage errors
  }
}

/**
 * One-time, non-destructive migration that adds the `Transfers` category,
 * merges transfer starter keywords into existing rules (moving `AC XFR FROM GL`
 * from `Bank Fees & Internal` to `Transfers`), and includes `Transfers` +
 * `Investments` in `excludedCategories` on first migration.
 * Never deletes transactions or user custom rules.
 */
export function ensureTransfersCategoryAndRules(): void {
  if (!hasLocalStorage()) return;
  try {
    if (localStorage.getItem(KEYS.TRANSFERS_MIGRATION_MARKER) === 'done') return;

    // 1. Ensure 'Transfers' category exists (before system Other / Uncategorized)
    const rawCats = localStorage.getItem(KEYS.CATEGORIES);
    if (rawCats) {
      const parsedCats = JSON.parse(rawCats) as unknown;
      if (Array.isArray(parsedCats)) {
        const categories = parsedCats as CategoryDef[];
        const hasTransfers = categories.some(
          (c) => c.name.trim().toLowerCase() === 'transfers'
        );
        if (!hasTransfers) {
          const transferCat: CategoryDef = {
            id: 'cat-transfers',
            name: 'Transfers',
            color: '#475569',
          };
          const uncatIdx = categories.findIndex(
            (c) => c.name === UNCATEGORIZED_CATEGORY
          );
          const nextCats =
            uncatIdx >= 0
              ? [
                  ...categories.slice(0, uncatIdx),
                  transferCat,
                  ...categories.slice(uncatIdx),
                ]
              : [...categories, transferCat];
          safeWrite(KEYS.CATEGORIES, nextCats);
        }
      }
    }

    // 2. Ensure transfer starter rules exist without deleting any existing rules
    const rawRules = localStorage.getItem(KEYS.RULES);
    if (rawRules) {
      const parsedRules = JSON.parse(rawRules) as unknown;
      if (Array.isArray(parsedRules)) {
        const rules = (parsedRules as CategoryRule[]).map((rule) => {
          if (
            rule.keyword?.trim().toUpperCase() === 'AC XFR FROM GL' &&
            rule.category === 'Bank Fees & Internal'
          ) {
            return { ...rule, category: 'Transfers' };
          }
          return rule;
        });

        const existingKeywords = new Set(
          rules.map((r) => (r.keyword || '').trim().toUpperCase())
        );
        const existingIds = new Set(rules.map((r) => r.id));

        const missingRules: CategoryRule[] = [];
        TRANSFER_STARTER_KEYWORDS.forEach((keyword, idx) => {
          if (existingKeywords.has(keyword.trim().toUpperCase())) return;
          let ruleId = `rule-transfer-starter-${idx + 1}`;
          let suffix = 1;
          while (existingIds.has(ruleId)) {
            suffix += 1;
            ruleId = `rule-transfer-starter-${idx + 1}-${suffix}`;
          }
          existingIds.add(ruleId);
          missingRules.push({
            id: ruleId,
            keyword,
            category: 'Transfers',
            matchType: 'contains',
          });
        });

        safeWrite(KEYS.RULES, [...missingRules, ...rules]);
      }
    }

    // 3. Ensure excludedCategories includes Transfers & Investments on first migration
    const rawSettings = localStorage.getItem(KEYS.SETTINGS);
    if (rawSettings) {
      const parsedSettings = JSON.parse(rawSettings) as Partial<AppSettings>;
      if (
        Array.isArray(parsedSettings.excludedCategories) &&
        !parsedSettings.excludedCategories.includes('Transfers')
      ) {
        const nextExcluded = Array.from(
          new Set([
            ...parsedSettings.excludedCategories,
            'Transfers',
            'Investments',
          ])
        );
        safeWrite(KEYS.SETTINGS, {
          ...parsedSettings,
          excludedCategories: nextExcluded,
        });
      }
    }

    localStorage.setItem(KEYS.TRANSFERS_MIGRATION_MARKER, 'done');
  } catch {
    // ignore storage errors
  }
}

migrateTransactionIdsV2();
ensureTransfersCategoryAndRules();

export function loadTransactions(): Transaction[] {
  const data = safeRead<Transaction[]>(KEYS.TRANSACTIONS, []);
  if (!Array.isArray(data)) return [];
  const { transactions, changed } = migrateTransactionsToV2(data);
  if (changed) {
    safeWrite(KEYS.TRANSACTIONS, transactions);
    if (hasLocalStorage()) {
      try {
        localStorage.setItem(KEYS.IDS_V2_MIGRATION_MARKER, 'done');
      } catch {
        // ignore
      }
    }
  }
  return transactions;
}

export function saveTransactions(transactions: Transaction[]): void {
  safeWrite(KEYS.TRANSACTIONS, transactions);
}

export function loadRules(): CategoryRule[] {
  ensureTransfersCategoryAndRules();
  const data = safeRead<CategoryRule[] | null>(KEYS.RULES, null);
  return Array.isArray(data) ? data : DEFAULT_RULES;
}

export function saveRules(rules: CategoryRule[]): void {
  safeWrite(KEYS.RULES, rules);
}

export function loadCategories(): CategoryDef[] {
  ensureTransfersCategoryAndRules();
  const data = safeRead<CategoryDef[] | null>(KEYS.CATEGORIES, null);
  if (!Array.isArray(data) || data.length === 0) {
    return DEFAULT_CATEGORIES;
  }
  const hasUncategorized = data.some((c) => c.name === UNCATEGORIZED_CATEGORY);
  if (!hasUncategorized) {
    return [
      ...data,
      {
        id: 'cat-uncategorized',
        name: UNCATEGORIZED_CATEGORY,
        color: '#94a3b8',
        isSystem: true,
      },
    ];
  }
  return data;
}

export function saveCategories(categories: CategoryDef[]): void {
  safeWrite(KEYS.CATEGORIES, categories);
}

export function loadImportHistory(): ImportLogEntry[] {
  const data = safeRead<ImportLogEntry[]>(KEYS.IMPORT_HISTORY, []);
  return Array.isArray(data) ? data : [];
}

export function saveImportHistory(history: ImportLogEntry[]): void {
  safeWrite(KEYS.IMPORT_HISTORY, history);
}

export function loadPendingImport(): PendingImportState | null {
  const data = safeRead<PendingImportState | null>(KEYS.PENDING_IMPORT, null);
  if (!data || typeof data !== 'object' || !Array.isArray(data.items)) {
    return null;
  }
  return data;
}

export function savePendingImport(state: PendingImportState | null): void {
  if (!state) {
    safeRemove(KEYS.PENDING_IMPORT);
    return;
  }
  safeWrite(KEYS.PENDING_IMPORT, state);
}

export function loadCsvPresets(): CsvColumnMappingPreset[] {
  const data = safeRead<CsvColumnMappingPreset[]>(KEYS.CSV_PRESETS, []);
  return Array.isArray(data) ? data : [];
}

export function saveCsvPresets(presets: CsvColumnMappingPreset[]): void {
  safeWrite(KEYS.CSV_PRESETS, presets);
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
  ensureTransfersCategoryAndRules();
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
    truePersonalSpending: saved.truePersonalSpending ?? false,
    excludedCategories: Array.isArray(saved.excludedCategories)
      ? saved.excludedCategories
      : DEFAULT_SETTINGS.excludedCategories,
    lastBackupAt:
      typeof saved.lastBackupAt === 'string' ? saved.lastBackupAt : undefined,
    dismissedMatchPairs: Array.isArray(saved.dismissedMatchPairs)
      ? saved.dismissedMatchPairs
      : [],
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
    version: 1,
    exportedAt,
    ...payload,
    settings: payload.settings
      ? { ...payload.settings, lastBackupAt: exportedAt }
      : { lastBackupAt: exportedAt },
  };
  const dateStamp = exportedAt.slice(0, 10);
  downloadFile(
    JSON.stringify(backup, null, 2),
    `kotak-ledger-backup-${dateStamp}.json`,
    'application/json'
  );
  // Persist lastBackupAt without clobbering other settings
  const currentSettings = loadSettings();
  saveSettings({ ...currentSettings, lastBackupAt: exportedAt });
  return exportedAt;
}

export function exportCleanedCSV(transactions: Transaction[]): void {
  const headers = [
    'Date',
    'Month',
    'Source',
    'Type',
    'Amount',
    'Category',
    'Merchant',
    'Description',
    'Payment Mode',
    'Ref No',
    'Balance',
    'Notes',
  ];

  const escapeCSV = (value: string | number | undefined) => {
    const str = value === undefined || value === null ? '' : String(value);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = [...transactions]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((tx) =>
      [
        tx.date,
        tx.monthKey,
        tx.source === 'manual' ? 'Manual' : 'Kotak CSV',
        tx.type,
        tx.amount.toFixed(2),
        tx.category,
        tx.merchant,
        tx.description,
        tx.paymentMode ?? (tx.source === 'kotak_csv' ? 'Kotak Bank' : ''),
        tx.refNo,
        tx.balance !== undefined ? tx.balance.toFixed(2) : '',
        tx.notes ?? '',
      ]
        .map(escapeCSV)
        .join(',')
    );

  const dateStamp = new Date().toISOString().slice(0, 10);
  downloadFile(
    [headers.join(','), ...rows].join('\n'),
    `kotak-ledger-transactions-${dateStamp}.csv`,
    'text/csv;charset=utf-8;'
  );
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
}
