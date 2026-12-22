import {
  FileCheck2,
  LogOut,
  Menu,
  Plus,
  UploadCloud,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { ConfirmModal } from './components/ConfirmModal';
import { CsvUploadModal } from './components/CsvUploadModal';
import { ImportReviewModal } from './components/ImportReviewModal';
import { ManualEntryModal } from './components/ManualEntryModal';
import { MonthlyEntryModal } from './components/MonthlyEntryModal';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import {
  CATEGORY_COLOR_PALETTE,
  DEFAULT_CATEGORIES,
  DEFAULT_EXCLUDED_CATEGORIES,
  DEFAULT_RULES,
  DEFAULT_SETTINGS,
  UNCATEGORIZED_CATEGORY,
} from './data/defaults';
import {
  clearAllRemoteData,
  deleteRemoteTransaction,
  replaceRemoteCategories,
  replaceRemoteRules,
  saveRemotePendingImport,
  saveRemoteSettings,
  upsertRemoteImportHistory,
  upsertRemoteTransactions,
  type RemoteUserData,
} from './lib/neonRepo';
import {
  DEFAULT_INVESTMENT_HOLDINGS,
  isUnassignedInvestmentTransaction,
  loadCustomInvestmentHoldings,
  loadHoldingOverrides,
  loadPortfolioUpdatedAt,
  saveCustomInvestmentHoldings,
  saveHoldingOverrides,
  savePortfolioUpdatedAt,
  withTransactionHoldingTag,
  type HoldingOverridesMap,
  type InvestmentHolding,
  type InvestmentKind,
} from './data/investments';
import { createMockTransactions } from './data/mockData';
import { HomePage } from './pages/HomePage';
import { InvestmentsPage } from './pages/InvestmentsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TransactionsPage } from './pages/TransactionsPage';
import type {
  AppBackupData,
  AppSettings,
  CategoryDef,
  CategoryRule,
  CsvColumnMappingPreset,
  ImportLogEntry,
  PageId,
  PaymentMode,
  PendingImportState,
  ThemePreference,
  ToastMessage,
  Transaction,
  TransactionFilters,
  TransactionType,
} from './types';
import { applyRulesToTransactions, ruleMatchesTransaction } from './utils/categorizer';
import { generateId } from './utils/format';
import { parseGenericCSV } from './utils/genericCsvParser';
import { parseKotakCSV } from './utils/kotakParser';
import { findPossibleManualMatches } from './utils/manualMatcher';
import { usePwaInstall } from './utils/pwa';
import {
  clearAllStoredData,
  exportBackupJSON,
  exportCleanedCSV,
  loadCategories,
  loadCsvPresets,
  loadImportHistory,
  loadPendingImport,
  loadRules,
  loadSettings,
  loadTransactions,
  saveCategories,
  saveCsvPresets,
  saveImportHistory,
  savePendingImport,
  saveRules,
  saveSettings,
  saveTransactions,
} from './utils/storage';

const PAGE_TITLES: Record<PageId, string> = {
  home: 'Home',
  transactions: 'Transactions',
  investments: 'Investments',
  settings: 'Settings',
};

const THEME_CYCLE_ORDER: ThemePreference[] = ['system', 'light', 'dark'];

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function getMerchantGroupKey(merchant: string): string {
  return merchant.trim().toUpperCase() || 'UNKNOWN';
}

export interface CloudSessionProps {
  userId: string;
  email: string;
  initialData: RemoteUserData;
  isOnline: boolean;
  onSignOut: () => void | Promise<void>;
  onSyncError: (message: string) => void;
  onClearSyncError: () => void;
  onRefresh: () => void | Promise<void>;
}

interface AppProps {
  cloudSession?: CloudSessionProps;
}

export function App({ cloudSession }: AppProps = {}) {
  const isCloud = Boolean(cloudSession);
  const localMigratedAtRef = useRef<string | null>(
    cloudSession?.initialData.localMigratedAt ?? null
  );
  const pendingImportSyncTimerRef = useRef<number | null>(null);

  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    cloudSession ? cloudSession.initialData.transactions : loadTransactions()
  );
  const [rules, setRules] = useState<CategoryRule[]>(() =>
    cloudSession ? cloudSession.initialData.rules : loadRules()
  );
  const [categories, setCategories] = useState<CategoryDef[]>(() =>
    cloudSession ? cloudSession.initialData.categories : loadCategories()
  );
  const [importHistory, setImportHistory] = useState<ImportLogEntry[]>(() =>
    cloudSession ? cloudSession.initialData.importHistory : loadImportHistory()
  );
  const [settings, setSettings] = useState<AppSettings>(() =>
    cloudSession ? cloudSession.initialData.settings : loadSettings()
  );
  const [pendingImport, setPendingImport] = useState<PendingImportState | null>(() =>
    cloudSession ? cloudSession.initialData.pendingImport : loadPendingImport()
  );
  const [csvPresets, setCsvPresets] = useState<CsvColumnMappingPreset[]>(() =>
    cloudSession ? cloudSession.initialData.csvPresets : loadCsvPresets()
  );

  const [activePage, setActivePage] = useState<PageId>('home');
  const [tabletMenuOpen, setTabletMenuOpen] = useState(false);

  // Selected month on Home (defaults to latest month when available, else ALL)
  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const txs = cloudSession ? cloudSession.initialData.transactions : loadTransactions();
    if (txs.length === 0) return 'ALL';
    const months = Array.from(new Set(txs.map((t) => t.monthKey))).sort((a, b) =>
      b.localeCompare(a)
    );
    return months[0] ?? 'ALL';
  });

  // Filters on Transactions page
  const [txFilters, setTxFilters] = useState<TransactionFilters>({
    search: '',
    month: 'ALL',
    category: 'ALL',
    type: 'ALL',
    source: 'ALL',
    uncategorizedOnly: false,
  });

  // Modals
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [reviewModalOpen, setReviewModalOpen] = useState(true);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [monthlyModalOpen, setMonthlyModalOpen] = useState(false);
  const [editingManualTx, setEditingManualTx] = useState<Transaction | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [deleteTargetTx, setDeleteTargetTx] = useState<Transaction | null>(null);

  // PWA install prompt state
  const {
    canInstall: canInstallPwa,
    isInstalled: isPwaInstalled,
    promptInstall: promptPwaInstall,
  } = usePwaInstall();

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback(
    (
      title: string,
      description?: string,
      variant: ToastMessage['variant'] = 'success'
    ) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const runCloudSync = useCallback(
    (operation: () => Promise<void>, errorContext = 'Cloud sync failed') => {
      if (!cloudSession) return;
      if (!cloudSession.isOnline) {
        const msg = 'You are offline. Change was not saved to Neon Postgres.';
        cloudSession.onSyncError(msg);
        addToast(errorContext, msg, 'error');
        return;
      }
      void operation()
        .then(() => {
          cloudSession.onClearSyncError();
        })
        .catch((err) => {
          const msg = err instanceof Error ? err.message : String(err);
          cloudSession.onSyncError(msg);
          addToast(errorContext, msg, 'error');
        });
    },
    [cloudSession, addToast]
  );

  const cancelPendingImportSync = useCallback(() => {
    if (pendingImportSyncTimerRef.current !== null) {
      window.clearTimeout(pendingImportSyncTimerRef.current);
      pendingImportSyncTimerRef.current = null;
    }
  }, []);

  const schedulePendingImportSync = useCallback(
    (nextPending: PendingImportState | null) => {
      if (!cloudSession) return;
      cancelPendingImportSync();
      pendingImportSyncTimerRef.current = window.setTimeout(() => {
        pendingImportSyncTimerRef.current = null;
        runCloudSync(
          () => saveRemotePendingImport(cloudSession.userId, nextPending),
          'Failed to sync import review'
        );
      }, 250);
    },
    [cloudSession, cancelPendingImportSync, runCloudSync]
  );

  useEffect(() => {
    return () => {
      cancelPendingImportSync();
    };
  }, [cancelPendingImportSync]);

  // Persist to localStorage whenever state changes (disabled in Neon cloud mode)
  useEffect(() => {
    if (isCloud) return;
    saveTransactions(transactions);
  }, [isCloud, transactions]);

  useEffect(() => {
    if (isCloud) return;
    saveRules(rules);
  }, [isCloud, rules]);

  useEffect(() => {
    if (isCloud) return;
    saveCategories(categories);
  }, [isCloud, categories]);

  useEffect(() => {
    if (isCloud) return;
    saveImportHistory(importHistory);
  }, [isCloud, importHistory]);

  useEffect(() => {
    if (isCloud) return;
    savePendingImport(pendingImport);
  }, [isCloud, pendingImport]);

  useEffect(() => {
    if (isCloud) return;
    saveCsvPresets(csvPresets);
  }, [isCloud, csvPresets]);

  const themePreference: ThemePreference = settings.themePreference ?? 'system';
  const isDark = settings.theme === 'dark';

  useEffect(() => {
    if (isCloud) {
      try {
        localStorage.setItem('kotak-ledger-theme', isDark ? 'dark' : 'light');
      } catch {
        // ignore
      }
    } else {
      saveSettings(settings);
    }
    document.documentElement.classList.toggle('dark', isDark);
  }, [isCloud, settings, isDark]);

  // Live sync with system color-scheme preference when themePreference === 'system'
  useEffect(() => {
    if (
      themePreference !== 'system' ||
      typeof window === 'undefined' ||
      !window.matchMedia
    ) {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      const nextTheme: 'light' | 'dark' = event.matches ? 'dark' : 'light';
      setSettings((prev) => {
        if ((prev.themePreference ?? 'system') !== 'system' || prev.theme === nextTheme) {
          return prev;
        }
        return { ...prev, theme: nextTheme };
      });
    };

    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [themePreference]);

  const validCategoryNames = useMemo(
    () => new Set(categories.map((c) => c.name)),
    [categories]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((tx) => {
      if (tx.monthKey) set.add(tx.monthKey);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const [customHoldings, setCustomHoldings] = useState<InvestmentHolding[]>(() =>
    loadCustomInvestmentHoldings()
  );
  const [holdingOverrides, setHoldingOverrides] = useState<HoldingOverridesMap>(() =>
    loadHoldingOverrides()
  );
  const [portfolioUpdatedAt, setPortfolioUpdatedAt] = useState<string | null>(() =>
    loadPortfolioUpdatedAt()
  );

  const investmentHoldings = useMemo(
    () =>
      [...DEFAULT_INVESTMENT_HOLDINGS, ...customHoldings].map((h) => ({
        ...h,
        ...(holdingOverrides[h.id] ?? {}),
      })),
    [customHoldings, holdingOverrides]
  );

  const uncategorizedCount = useMemo(
    () => transactions.filter((tx) => tx.category === UNCATEGORIZED_CATEGORY).length,
    [transactions]
  );

  const unassignedInvestmentsCount = useMemo(
    () => transactions.filter(isUnassignedInvestmentTransaction).length,
    [transactions]
  );

  const manualMatches = useMemo(
    () =>
      findPossibleManualMatches(transactions, settings.dismissedMatchPairs ?? []),
    [transactions, settings.dismissedMatchPairs]
  );

  const handleChangeThemePreference = useCallback(
    (pref: ThemePreference) => {
      const resolvedTheme: 'light' | 'dark' =
        pref === 'system' ? getSystemTheme() : pref;
      const nextSettings: AppSettings = {
        ...settings,
        themePreference: pref,
        theme: resolvedTheme,
      };
      setSettings(nextSettings);
      if (cloudSession) {
        runCloudSync(
          () =>
            saveRemoteSettings(
              cloudSession.userId,
              nextSettings,
              csvPresets,
              localMigratedAtRef.current
            ),
          'Failed to save theme preference'
        );
      }
    },
    [settings, csvPresets, cloudSession, runCloudSync]
  );

  const handleCycleTheme = useCallback(() => {
    const currentIdx = THEME_CYCLE_ORDER.indexOf(themePreference);
    const nextPref =
      THEME_CYCLE_ORDER[(currentIdx + 1) % THEME_CYCLE_ORDER.length];
    handleChangeThemePreference(nextPref);
  }, [themePreference, handleChangeThemePreference]);

  const handleChangeExcludedCategories = useCallback(
    (cats: string[]) => {
      const nextSettings: AppSettings = { ...settings, excludedCategories: cats };
      setSettings(nextSettings);
      if (cloudSession) {
        runCloudSync(
          () =>
            saveRemoteSettings(
              cloudSession.userId,
              nextSettings,
              csvPresets,
              localMigratedAtRef.current
            ),
          'Failed to save excluded categories'
        );
      }
    },
    [settings, csvPresets, cloudSession, runCloudSync]
  );

  const handleDismissMatch = useCallback(
    (pairKey: string) => {
      const existing = settings.dismissedMatchPairs ?? [];
      if (existing.includes(pairKey)) return;
      const nextSettings: AppSettings = {
        ...settings,
        dismissedMatchPairs: [...existing, pairKey],
      };
      setSettings(nextSettings);
      if (cloudSession) {
        runCloudSync(
          () =>
            saveRemoteSettings(
              cloudSession.userId,
              nextSettings,
              csvPresets,
              localMigratedAtRef.current
            ),
          'Failed to save match dismissal'
        );
      }
      addToast('Marked as separate transactions', undefined, 'info');
    },
    [settings, csvPresets, cloudSession, runCloudSync, addToast]
  );

  const handleDeleteCsvPreset = useCallback(
    (id: string) => {
      const nextPresets = csvPresets.filter((p) => p.id !== id);
      setCsvPresets(nextPresets);
      if (cloudSession) {
        runCloudSync(
          () =>
            saveRemoteSettings(
              cloudSession.userId,
              settings,
              nextPresets,
              localMigratedAtRef.current
            ),
          'Failed to delete CSV preset'
        );
      }
      addToast('CSV preset deleted', undefined, 'info');
    },
    [csvPresets, settings, cloudSession, runCloudSync, addToast]
  );

  // Category actions
  const handleAddCategory = useCallback(
    (name: string, color?: string): CategoryDef | null => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const existing = categories.find(
        (c) => c.name.toLowerCase() === trimmed.toLowerCase()
      );
      if (existing) {
        addToast(
          'Category already exists',
          `"${existing.name}" is already in your list.`,
          'info'
        );
        return existing;
      }
      const nextColor =
        color ?? CATEGORY_COLOR_PALETTE[categories.length % CATEGORY_COLOR_PALETTE.length];
      const newCat: CategoryDef = {
        id: generateId('cat'),
        name: trimmed,
        color: nextColor,
      };
      const withoutSystem = categories.filter((c) => !c.isSystem);
      const systemCats = categories.filter((c) => c.isSystem);
      const nextCategories = [...withoutSystem, newCat, ...systemCats];
      setCategories(nextCategories);
      if (cloudSession) {
        runCloudSync(
          () => replaceRemoteCategories(cloudSession.userId, nextCategories),
          'Failed to save category'
        );
      }
      addToast('Category added', `"${trimmed}" is now available.`);
      return newCat;
    },
    [categories, cloudSession, runCloudSync, addToast]
  );

  const handleRenameCategory = useCallback(
    (id: string, newName: string) => {
      const target = categories.find((c) => c.id === id);
      if (!target || target.isSystem) return;
      const trimmed = newName.trim();
      if (!trimmed || trimmed === target.name) return;
      if (
        categories.some(
          (c) => c.id !== id && c.name.toLowerCase() === trimmed.toLowerCase()
        )
      ) {
        addToast('Name already used', `Another category is named "${trimmed}".`, 'warning');
        return;
      }
      const oldName = target.name;
      const nextCategories = categories.map((c) =>
        c.id === id ? { ...c, name: trimmed } : c
      );
      let rulesChanged = false;
      const nextRules = rules.map((r) => {
        if (r.category !== oldName) return r;
        rulesChanged = true;
        return { ...r, category: trimmed };
      });
      const changedTxs: Transaction[] = [];
      const nextTransactions = transactions.map((tx) => {
        if (tx.category !== oldName) return tx;
        const updatedTx = { ...tx, category: trimmed };
        changedTxs.push(updatedTx);
        return updatedTx;
      });
      const excludedChanged = settings.excludedCategories.includes(oldName);
      const nextSettings: AppSettings = excludedChanged
        ? {
            ...settings,
            excludedCategories: settings.excludedCategories.map((c) =>
              c === oldName ? trimmed : c
            ),
          }
        : settings;

      setCategories(nextCategories);
      if (rulesChanged) setRules(nextRules);
      if (changedTxs.length > 0) setTransactions(nextTransactions);
      if (excludedChanged) setSettings(nextSettings);

      if (cloudSession) {
        runCloudSync(async () => {
          await replaceRemoteCategories(cloudSession.userId, nextCategories);
          if (rulesChanged) {
            await replaceRemoteRules(cloudSession.userId, nextRules);
          }
          if (changedTxs.length > 0) {
            await upsertRemoteTransactions(cloudSession.userId, changedTxs);
          }
          if (excludedChanged) {
            await saveRemoteSettings(
              cloudSession.userId,
              nextSettings,
              csvPresets,
              localMigratedAtRef.current
            );
          }
        }, 'Failed to rename category');
      }

      addToast('Category renamed', `"${oldName}" → "${trimmed}" across all records.`);
    },
    [categories, rules, transactions, settings, csvPresets, cloudSession, runCloudSync, addToast]
  );

  const handleUpdateCategoryColor = useCallback(
    (id: string, color: string) => {
      const nextCategories = categories.map((c) => (c.id === id ? { ...c, color } : c));
      setCategories(nextCategories);
      if (cloudSession) {
        runCloudSync(
          () => replaceRemoteCategories(cloudSession.userId, nextCategories),
          'Failed to update category color'
        );
      }
    },
    [categories, cloudSession, runCloudSync]
  );

  const handleDeleteCategory = useCallback(
    (cat: CategoryDef) => {
      if (cat.isSystem) return;
      const nextCategories = categories.filter((c) => c.id !== cat.id);
      let rulesChanged = false;
      const nextRules = rules.map((r) => {
        if (r.category !== cat.name) return r;
        rulesChanged = true;
        return { ...r, category: UNCATEGORIZED_CATEGORY };
      });
      const changedTxs: Transaction[] = [];
      const nextTransactions = transactions.map((tx) => {
        if (tx.category !== cat.name) return tx;
        const updatedTx = { ...tx, category: UNCATEGORIZED_CATEGORY };
        changedTxs.push(updatedTx);
        return updatedTx;
      });
      const excludedChanged = settings.excludedCategories.includes(cat.name);
      const nextSettings: AppSettings = excludedChanged
        ? {
            ...settings,
            excludedCategories: settings.excludedCategories.filter((c) => c !== cat.name),
          }
        : settings;

      setCategories(nextCategories);
      if (rulesChanged) setRules(nextRules);
      if (changedTxs.length > 0) setTransactions(nextTransactions);
      if (excludedChanged) setSettings(nextSettings);

      if (cloudSession) {
        runCloudSync(async () => {
          await replaceRemoteCategories(cloudSession.userId, nextCategories);
          if (rulesChanged) {
            await replaceRemoteRules(cloudSession.userId, nextRules);
          }
          if (changedTxs.length > 0) {
            await upsertRemoteTransactions(cloudSession.userId, changedTxs);
          }
          if (excludedChanged) {
            await saveRemoteSettings(
              cloudSession.userId,
              nextSettings,
              csvPresets,
              localMigratedAtRef.current
            );
          }
        }, 'Failed to delete category');
      }

      addToast(
        'Category deleted',
        `Transactions moved to "${UNCATEGORIZED_CATEGORY}".`,
        'info'
      );
    },
    [categories, rules, transactions, settings, csvPresets, cloudSession, runCloudSync, addToast]
  );

  // CSV Upload -> Persisted Phase 2 Import Review
  const startReviewFromResult = useCallback(
    (
      fileName: string,
      sourceBank: string,
      result: ReturnType<typeof parseKotakCSV>
    ) => {
      if (result.error) {
        addToast('CSV import failed', result.error, 'error');
        return;
      }

      if (result.reviewItems.length === 0) {
        const logEntry: ImportLogEntry = {
          id: generateId('imp'),
          fileName,
          importedAt: new Date().toISOString(),
          totalRows: result.totalValidRows,
          importedCount: 0,
          duplicateCount: result.duplicateCount,
          uncategorizedCount: 0,
        };
        setImportHistory((prev) => [logEntry, ...prev]);
        if (cloudSession) {
          runCloudSync(
            () => upsertRemoteImportHistory(cloudSession.userId, [logEntry]),
            'Failed to save import history'
          );
        }
        addToast(
          `No new transactions (${result.duplicateCount} duplicates skipped)`,
          fileName,
          'info'
        );
        return;
      }

      const nextPending: PendingImportState = {
        id: generateId('rev'),
        fileName,
        sourceBank,
        createdAt: new Date().toISOString(),
        totalValidRows: result.totalValidRows,
        duplicateCount: result.duplicateCount,
        items: result.reviewItems,
      };
      setPendingImport(nextPending);
      setReviewModalOpen(true);
      if (cloudSession) {
        cancelPendingImportSync();
        runCloudSync(
          () => saveRemotePendingImport(cloudSession.userId, nextPending),
          'Failed to save pending import review'
        );
      }
    },
    [cloudSession, cancelPendingImportSync, runCloudSync, addToast]
  );

  const handleUploadKotakCSV = useCallback(
    (csvText: string, fileName: string) => {
      const existingIds = new Set(transactions.map((t) => t.id));
      const legacyIds = new Set<string>();
      for (const tx of transactions) {
        if (tx.legacyId) legacyIds.add(tx.legacyId);
      }

      const result = parseKotakCSV(
        csvText,
        existingIds,
        rules,
        validCategoryNames,
        legacyIds
      );
      startReviewFromResult(fileName, 'Kotak 811', result);
    },
    [transactions, rules, validCategoryNames, startReviewFromResult]
  );

  const handleUploadGenericCSV = useCallback(
    (
      csvText: string,
      fileName: string,
      mapping: CsvColumnMappingPreset,
      savePreset: boolean
    ) => {
      if (savePreset) {
        const exists = csvPresets.some((p) => p.id === mapping.id);
        const nextPresets = exists
          ? csvPresets.map((p) => (p.id === mapping.id ? mapping : p))
          : [mapping, ...csvPresets];
        setCsvPresets(nextPresets);
        if (cloudSession) {
          runCloudSync(
            () =>
              saveRemoteSettings(
                cloudSession.userId,
                settings,
                nextPresets,
                localMigratedAtRef.current
              ),
            'Failed to save CSV preset'
          );
        }
      }

      const existingIds = new Set(transactions.map((t) => t.id));
      const legacyIds = new Set<string>();
      for (const tx of transactions) {
        if (tx.legacyId) legacyIds.add(tx.legacyId);
      }

      const result = parseGenericCSV(
        csvText,
        mapping,
        existingIds,
        rules,
        validCategoryNames,
        legacyIds
      );
      startReviewFromResult(
        fileName,
        mapping.name.trim() || 'Other Bank',
        result
      );
    },
    [
      csvPresets,
      settings,
      transactions,
      rules,
      validCategoryNames,
      cloudSession,
      runCloudSync,
      startReviewFromResult,
    ]
  );

  // Import Review callbacks
  const handleAcceptImportItem = useCallback(
    (txId: string) => {
      if (!pendingImport) return;
      const nextPending: PendingImportState = {
        ...pendingImport,
        items: pendingImport.items.map((item) =>
          item.transaction.id === txId ? { ...item, accepted: true } : item
        ),
      };
      setPendingImport(nextPending);
      schedulePendingImportSync(nextPending);
    },
    [pendingImport, schedulePendingImportSync]
  );

  const handleChangeImportItemCategory = useCallback(
    (txId: string, newCat: string) => {
      if (!pendingImport) return;
      const isUncategorized = newCat === UNCATEGORIZED_CATEGORY;
      const nextPending: PendingImportState = {
        ...pendingImport,
        items: pendingImport.items.map((item) => {
          if (item.transaction.id !== txId) return item;
          return {
            ...item,
            suggestedCategory: newCat,
            isUncategorized,
            accepted: !isUncategorized,
            transaction: {
              ...item.transaction,
              category: newCat,
              manualCategory: true,
            },
          };
        }),
      };
      setPendingImport(nextPending);
      schedulePendingImportSync(nextPending);
    },
    [pendingImport, schedulePendingImportSync]
  );

  const handleAcceptImportGroup = useCallback(
    (merchantKey: string) => {
      if (!pendingImport) return;
      const nextPending: PendingImportState = {
        ...pendingImport,
        items: pendingImport.items.map((item) => {
          if (item.isUncategorized) return item;
          if (getMerchantGroupKey(item.transaction.merchant) !== merchantKey) {
            return item;
          }
          return { ...item, accepted: true };
        }),
      };
      setPendingImport(nextPending);
      schedulePendingImportSync(nextPending);
    },
    [pendingImport, schedulePendingImportSync]
  );

  const handleChangeImportGroupCategory = useCallback(
    (merchantKey: string, newCat: string) => {
      if (!pendingImport) return;
      const isUncategorized = newCat === UNCATEGORIZED_CATEGORY;
      const nextPending: PendingImportState = {
        ...pendingImport,
        items: pendingImport.items.map((item) => {
          if (getMerchantGroupKey(item.transaction.merchant) !== merchantKey) {
            return item;
          }
          return {
            ...item,
            suggestedCategory: newCat,
            isUncategorized,
            accepted: !isUncategorized,
            transaction: {
              ...item.transaction,
              category: newCat,
              manualCategory: true,
            },
          };
        }),
      };
      setPendingImport(nextPending);
      schedulePendingImportSync(nextPending);
    },
    [pendingImport, schedulePendingImportSync]
  );

  const handleAcceptAllShownImport = useCallback(
    (visibleTxIds: string[]) => {
      if (!pendingImport) return;
      const idSet = new Set(visibleTxIds);
      const nextPending: PendingImportState = {
        ...pendingImport,
        items: pendingImport.items.map((item) => {
          if (item.isUncategorized || !idSet.has(item.transaction.id)) {
            return item;
          }
          return { ...item, accepted: true };
        }),
      };
      setPendingImport(nextPending);
      schedulePendingImportSync(nextPending);
    },
    [pendingImport, schedulePendingImportSync]
  );

  const handleFinishImport = useCallback(() => {
    if (!pendingImport) return;

    const unacceptedCategorized = pendingImport.items.filter(
      (item) => !item.isUncategorized && !item.accepted
    );
    if (unacceptedCategorized.length > 0) {
      addToast(
        'Review incomplete',
        `Please accept the remaining ${unacceptedCategorized.length} categorised ${unacceptedCategorized.length === 1 ? 'row' : 'rows'} before finishing.`,
        'warning'
      );
      return;
    }

    const toSave: Transaction[] = pendingImport.items.map((item) => {
      const resolvedCategory = item.isUncategorized
        ? UNCATEGORIZED_CATEGORY
        : item.suggestedCategory || item.transaction.category || UNCATEGORIZED_CATEGORY;
      return {
        ...item.transaction,
        category: resolvedCategory,
        manualCategory: !item.isUncategorized,
      };
    });

    const uncategorizedCount = pendingImport.items.filter(
      (item) => item.isUncategorized
    ).length;
    const duplicateCount = pendingImport.duplicateCount;
    const importedCount = toSave.length;

    const wasEmpty = transactions.length === 0;
    setTransactions((prev) => [...toSave, ...prev]);

    if (wasEmpty && toSave.length > 0) {
      const months = Array.from(new Set(toSave.map((t) => t.monthKey))).sort((a, b) =>
        b.localeCompare(a)
      );
      if (months[0]) setSelectedMonth(months[0]);
    }

    const logEntry: ImportLogEntry = {
      id: generateId('imp'),
      fileName: pendingImport.fileName,
      importedAt: new Date().toISOString(),
      totalRows: pendingImport.totalValidRows,
      importedCount,
      duplicateCount,
      uncategorizedCount,
    };
    setImportHistory((prev) => [logEntry, ...prev]);

    cancelPendingImportSync();
    setPendingImport(null);
    setReviewModalOpen(true);

    if (cloudSession) {
      runCloudSync(async () => {
        await upsertRemoteTransactions(cloudSession.userId, toSave);
        await upsertRemoteImportHistory(cloudSession.userId, [logEntry]);
        await saveRemotePendingImport(cloudSession.userId, null);
      }, 'Failed to save imported transactions');
    }

    addToast(
      `Imported ${importedCount} ${importedCount === 1 ? 'transaction' : 'transactions'} • ${duplicateCount} ${duplicateCount === 1 ? 'duplicate' : 'duplicates'} skipped • ${uncategorizedCount} saved as Other`,
      pendingImport.fileName
    );
  }, [
    pendingImport,
    transactions.length,
    cloudSession,
    cancelPendingImportSync,
    runCloudSync,
    addToast,
  ]);

  const handleCancelImport = useCallback(() => {
    cancelPendingImportSync();
    setPendingImport(null);
    setReviewModalOpen(true);
    if (cloudSession) {
      runCloudSync(
        () => saveRemotePendingImport(cloudSession.userId, null),
        'Failed to clear pending import review'
      );
    }
    addToast('Import review discarded', undefined, 'info');
  }, [cloudSession, cancelPendingImportSync, runCloudSync, addToast]);

  // Manual entry actions
  const handleSaveManualTransaction = useCallback(
    (data: {
      id?: string;
      date: string;
      description: string;
      amount: number;
      type: TransactionType;
      category: string;
      paymentMode: PaymentMode;
      notes: string;
    }) => {
      const monthKey = data.date.slice(0, 7);
      if (data.id) {
        const existing = transactions.find((tx) => tx.id === data.id);
        if (existing) {
          const updatedTx: Transaction = {
            ...existing,
            date: data.date,
            monthKey,
            description: data.description,
            merchant: data.description,
            amount: data.amount,
            type: data.type,
            category: data.category,
            paymentMode: data.paymentMode,
            notes: data.notes,
            manualCategory: true,
          };
          setTransactions((prev) =>
            prev.map((tx) => (tx.id === data.id ? updatedTx : tx))
          );
          if (cloudSession) {
            runCloudSync(
              () => upsertRemoteTransactions(cloudSession.userId, [updatedTx]),
              'Failed to update transaction'
            );
          }
        }
        addToast('Manual entry updated', data.description);
      } else {
        const newTx: Transaction = {
          id: generateId('manual'),
          date: data.date,
          monthKey,
          description: data.description,
          merchant: data.description,
          refNo: '',
          amount: data.amount,
          type: data.type,
          category: data.category,
          source: 'manual',
          paymentMode: data.paymentMode,
          notes: data.notes,
          manualCategory: true,
          createdAt: new Date().toISOString(),
        };
        setTransactions((prev) => [newTx, ...prev]);
        if (transactions.length === 0) {
          setSelectedMonth(monthKey);
        }
        if (cloudSession) {
          runCloudSync(
            () => upsertRemoteTransactions(cloudSession.userId, [newTx]),
            'Failed to save transaction'
          );
        }
        addToast('Manual transaction added', `${data.description} (${data.paymentMode})`);
      }
      setEditingManualTx(null);
    },
    [transactions, cloudSession, runCloudSync, addToast]
  );

  // Inline Transaction edits
  const handleUpdateTxCategory = useCallback(
    (txId: string, newCategory: string) => {
      const target = transactions.find((tx) => tx.id === txId);
      if (!target) return;
      const updatedTx: Transaction = {
        ...target,
        category: newCategory,
        manualCategory: true,
      };
      setTransactions((prev) => prev.map((tx) => (tx.id === txId ? updatedTx : tx)));
      if (cloudSession) {
        runCloudSync(
          () => upsertRemoteTransactions(cloudSession.userId, [updatedTx]),
          'Failed to update category'
        );
      }
    },
    [transactions, cloudSession, runCloudSync]
  );

  const handleToggleLock = useCallback(
    (txId: string) => {
      const target = transactions.find((tx) => tx.id === txId);
      if (!target) return;
      const nextLocked = !target.manualCategory;
      const updatedTx: Transaction = { ...target, manualCategory: nextLocked };
      setTransactions((prev) => prev.map((tx) => (tx.id === txId ? updatedTx : tx)));
      if (cloudSession) {
        runCloudSync(
          () => upsertRemoteTransactions(cloudSession.userId, [updatedTx]),
          'Failed to update lock status'
        );
      }
      addToast(
        nextLocked ? 'Row locked' : 'Row unlocked',
        nextLocked
          ? 'Re-running rules will skip this transaction.'
          : 'This row will update when rules re-run.',
        'info'
      );
    },
    [transactions, cloudSession, runCloudSync, addToast]
  );

  const handleUpdateTxNotes = useCallback(
    (txId: string, notes: string) => {
      const target = transactions.find((tx) => tx.id === txId);
      if (!target) return;
      const updatedTx: Transaction = { ...target, notes };
      setTransactions((prev) => prev.map((tx) => (tx.id === txId ? updatedTx : tx)));
      if (cloudSession) {
        runCloudSync(
          () => upsertRemoteTransactions(cloudSession.userId, [updatedTx]),
          'Failed to save note'
        );
      }
      addToast('Note saved', notes ? 'Updated transaction note.' : 'Cleared note.', 'info');
    },
    [transactions, cloudSession, runCloudSync, addToast]
  );

  const handleSaveMonthlyEntries = useCallback(
    (
      monthKey: string,
      entries: Array<{ category: string; amount: number; type: TransactionType }>
    ) => {
      const nowIso = new Date().toISOString();
      const prefix = `monthly|${monthKey}|`;
      const existingMonthlyIds = transactions
        .filter((tx) => tx.id.startsWith(prefix))
        .map((tx) => tx.id);

      const newMonthlyTxs: Transaction[] = entries.map((entry) => ({
        id: `${prefix}${entry.category}`,
        date: `${monthKey}-01`,
        monthKey,
        description: 'Monthly summary',
        merchant: entry.category,
        refNo: '',
        amount: entry.amount,
        type: entry.type,
        category: entry.category,
        source: 'manual',
        paymentMode: 'Other Bank',
        manualCategory: true,
        createdAt: nowIso,
      }));

      const newIds = new Set(newMonthlyTxs.map((tx) => tx.id));
      const removedIds = existingMonthlyIds.filter((id) => !newIds.has(id));

      setTransactions((prev) => [
        ...prev.filter((tx) => !tx.id.startsWith(prefix)),
        ...newMonthlyTxs,
      ]);
      setSelectedMonth(monthKey);

      if (cloudSession) {
        runCloudSync(async () => {
          if (newMonthlyTxs.length > 0) {
            await upsertRemoteTransactions(cloudSession.userId, newMonthlyTxs);
          }
          for (const id of removedIds) {
            await deleteRemoteTransaction(cloudSession.userId, id);
          }
        }, 'Failed to save monthly entries');
      }

      addToast(
        'Month saved',
        `Saved ${entries.length} ${entries.length === 1 ? 'category' : 'categories'} for ${monthKey}.`
      );
    },
    [transactions, cloudSession, runCloudSync, addToast]
  );

  const handleAssignInvestment = useCallback(
    (targetTx: Transaction, holdingId: string | null) => {
      const targetHolding = investmentHoldings.find((h) => h.id === holdingId);
      const nextCategory =
        targetHolding?.kind === 'lic'
          ? 'Insurance & LIC'
          : targetHolding
            ? 'Investments'
            : targetTx.category;

      const updatedTx: Transaction = {
        ...targetTx,
        category: nextCategory,
        tags: withTransactionHoldingTag(targetTx.tags, holdingId),
      };
      setTransactions((prev) =>
        prev.map((tx) => (tx.id === targetTx.id ? updatedTx : tx))
      );
      if (cloudSession) {
        runCloudSync(
          () => upsertRemoteTransactions(cloudSession.userId, [updatedTx]),
          'Failed to save investment assignment'
        );
      }
      const holdingName = targetHolding?.name ?? 'Starting total';
      addToast('Investment updated', `Linked to ${holdingName}.`);
    },
    [cloudSession, runCloudSync, investmentHoldings, addToast]
  );

  const handleUpdateHolding = useCallback(
    (holdingId: string, patch: Partial<InvestmentHolding>) => {
      const nowIso = new Date().toISOString();
      setHoldingOverrides((prev) => {
        const next: HoldingOverridesMap = {
          ...prev,
          [holdingId]: { ...(prev[holdingId] ?? {}), ...patch },
        };
        saveHoldingOverrides(next);
        return next;
      });
      setPortfolioUpdatedAt(nowIso);
      savePortfolioUpdatedAt(nowIso);
      addToast('Holding updated', 'Saved latest valuation and details.');
    },
    [addToast]
  );

  const handleAddInvestmentHolding = useCallback(
    (name: string, kind: InvestmentKind, initialInvested: number) => {
      const nowIso = new Date().toISOString();
      const newHolding: InvestmentHolding = {
        id: generateId(kind === 'stock' ? 'stock' : kind === 'lic' ? 'lic' : 'mf'),
        name,
        kind,
        initialInvested,
        ...(kind === 'stock'
          ? { quantity: 1, avgBuyPrice: initialInvested, currentPrice: initialInvested }
          : kind === 'mutual_fund'
            ? { investmentMode: 'Lump Sum' as const, currentValue: initialInvested }
            : { premium: 0, frequency: 'Monthly' as const }),
        isCustom: true,
      };
      setCustomHoldings((prev) => {
        const next = [...prev, newHolding];
        saveCustomInvestmentHoldings(next);
        return next;
      });
      setPortfolioUpdatedAt(nowIso);
      savePortfolioUpdatedAt(nowIso);
      addToast('Holding added', `${name} added to your portfolio.`);
    },
    [addToast]
  );

  const handleConfirmDeleteTransaction = useCallback(() => {
    if (!deleteTargetTx) return;
    const txId = deleteTargetTx.id;
    const desc = deleteTargetTx.description;
    setTransactions((prev) => prev.filter((tx) => tx.id !== txId));
    if (cloudSession) {
      runCloudSync(
        () => deleteRemoteTransaction(cloudSession.userId, txId),
        'Failed to delete transaction'
      );
    }
    addToast('Transaction deleted', desc, 'info');
    setDeleteTargetTx(null);
  }, [deleteTargetTx, cloudSession, runCloudSync, addToast]);

  // Rules actions
  const handleApplyAndSaveRule = useCallback(
    (_txId: string, keyword: string, category: string) => {
      const cleanedKw = keyword;
      if (!cleanedKw.trim()) return;

      const existingIdx = rules.findIndex(
        (r) => r.keyword.toLowerCase() === cleanedKw.toLowerCase()
      );
      let nextRules: CategoryRule[];
      if (existingIdx !== -1) {
        const updatedRule: CategoryRule = {
          ...rules[existingIdx],
          keyword: cleanedKw,
          category,
        };
        nextRules = [
          updatedRule,
          ...rules.filter((_, idx) => idx !== existingIdx),
        ];
      } else {
        const newRule: CategoryRule = {
          id: generateId('rule'),
          keyword: cleanedKw,
          category,
          matchType: 'contains',
        };
        nextRules = [newRule, ...rules];
      }

      setRules(nextRules);

      let affected = 0;
      const changedTxs: Transaction[] = [];
      const newRuleObj: CategoryRule = {
        id: 'temp',
        keyword: cleanedKw,
        category,
        matchType: 'contains',
      };
      const nextTransactions = transactions.map((tx) => {
        if (ruleMatchesTransaction(newRuleObj, tx.description, tx.merchant)) {
          if (tx.category !== category) {
            affected += 1;
          }
          const updatedTx: Transaction = { ...tx, category, manualCategory: false };
          changedTxs.push(updatedTx);
          return updatedTx;
        }
        return tx;
      });
      setTransactions(nextTransactions);

      if (cloudSession) {
        runCloudSync(async () => {
          await replaceRemoteRules(cloudSession.userId, nextRules);
          if (changedTxs.length > 0) {
            await upsertRemoteTransactions(cloudSession.userId, changedTxs);
          }
        }, 'Failed to save rule');
      }

      addToast(
        'Rule saved & applied',
        `"${cleanedKw}" → ${category} (${affected} updated)`
      );
    },
    [rules, transactions, cloudSession, runCloudSync, addToast]
  );

  const handleAddRule = useCallback(
    (keyword: string, category: string) => {
      if (!keyword.trim()) return;
      const newRule: CategoryRule = {
        id: generateId('rule'),
        keyword,
        category,
        matchType: 'contains',
      };
      const nextRules = [newRule, ...rules];
      setRules(nextRules);
      if (cloudSession) {
        runCloudSync(
          () => replaceRemoteRules(cloudSession.userId, nextRules),
          'Failed to add rule'
        );
      }
      addToast('Rule added', `"${keyword}" → ${category}`);
    },
    [rules, cloudSession, runCloudSync, addToast]
  );

  const handleUpdateRule = useCallback(
    (id: string, keyword: string, category: string) => {
      const nextRules = rules.map((r) =>
        r.id === id ? { ...r, keyword, category } : r
      );
      setRules(nextRules);
      if (cloudSession) {
        runCloudSync(
          () => replaceRemoteRules(cloudSession.userId, nextRules),
          'Failed to update rule'
        );
      }
      addToast('Rule updated', `"${keyword}" → ${category}`);
    },
    [rules, cloudSession, runCloudSync, addToast]
  );

  const handleDeleteRule = useCallback(
    (id: string) => {
      const nextRules = rules.filter((r) => r.id !== id);
      setRules(nextRules);
      if (cloudSession) {
        runCloudSync(
          () => replaceRemoteRules(cloudSession.userId, nextRules),
          'Failed to delete rule'
        );
      }
      addToast('Rule deleted', undefined, 'info');
    },
    [rules, cloudSession, runCloudSync, addToast]
  );

  const handleMoveRule = useCallback(
    (id: string, direction: 'up' | 'down') => {
      const idx = rules.findIndex((r) => r.id === id);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= rules.length) return;
      const nextRules = [...rules];
      const [moved] = nextRules.splice(idx, 1);
      nextRules.splice(targetIdx, 0, moved);
      setRules(nextRules);
      if (cloudSession) {
        runCloudSync(
          () => replaceRemoteRules(cloudSession.userId, nextRules),
          'Failed to reorder rules'
        );
      }
    },
    [rules, cloudSession, runCloudSync]
  );

  const handleRerunRules = useCallback(
    (includeManualOverrides: boolean) => {
      const { updated, changedCount } = applyRulesToTransactions(
        transactions,
        rules,
        validCategoryNames,
        { includeManualOverrides }
      );
      const changedTxs = updated.filter((tx, i) => {
        const prev = transactions[i];
        return (
          !prev ||
          prev.id !== tx.id ||
          prev.category !== tx.category ||
          prev.manualCategory !== tx.manualCategory ||
          prev.matchedRuleKeyword !== tx.matchedRuleKeyword
        );
      });
      setTransactions(updated);
      if (cloudSession && changedTxs.length > 0) {
        runCloudSync(
          () => upsertRemoteTransactions(cloudSession.userId, changedTxs),
          'Failed to save re-categorized transactions'
        );
      }
      addToast(
        'Rules re-run complete',
        `${changedCount} ${changedCount === 1 ? 'transaction' : 'transactions'} re-categorized.`
      );
    },
    [transactions, rules, validCategoryNames, cloudSession, runCloudSync, addToast]
  );

  // Navigation shortcuts
  const handleJumpToUncategorized = useCallback((month = 'ALL') => {
    setTxFilters({
      search: '',
      month,
      category: 'ALL',
      type: 'ALL',
      source: 'ALL',
      uncategorizedOnly: true,
    });
    setActivePage('transactions');
  }, []);

  const handleOpenCategoryTransactions = useCallback(
    (category: string, month: string) => {
      setTxFilters({
        search: '',
        month,
        category,
        type: 'ALL',
        source: 'ALL',
        uncategorizedOnly: false,
      });
      setActivePage('transactions');
    },
    []
  );

  const handleOpenAddModal = useCallback(() => {
    setEditingManualTx(null);
    setManualModalOpen(true);
  }, []);

  const handleOpenUploadModal = useCallback(() => {
    setUploadModalOpen(true);
  }, []);

  // Backup / Restore / Reset
  const handleExportJSON = useCallback(() => {
    const exportedAt = exportBackupJSON({
      transactions,
      rules,
      categories,
      importHistory,
      settings,
    });
    const nextSettings: AppSettings = {
      ...settings,
      lastBackupAt: exportedAt,
    };
    setSettings(nextSettings);
    if (cloudSession) {
      runCloudSync(
        () =>
          saveRemoteSettings(
            cloudSession.userId,
            nextSettings,
            csvPresets,
            localMigratedAtRef.current
          ),
        'Failed to save backup timestamp'
      );
    }
    addToast('Backup exported', 'Downloaded JSON backup file.');
  }, [transactions, rules, categories, importHistory, settings, csvPresets, cloudSession, runCloudSync, addToast]);

  const handleImportJSON = useCallback(
    (data: AppBackupData) => {
      if (cloudSession && !cloudSession.isOnline) {
        const msg = 'You are offline. Reconnect before restoring a backup to Neon Postgres.';
        cloudSession.onSyncError(msg);
        addToast('Restore blocked', msg, 'error');
        return;
      }

      const nextHistory = Array.isArray(data.importHistory) ? data.importHistory : [];
      const nextSettings: AppSettings = data.settings
        ? (() => {
            const nextPref =
              data.settings.themePreference ?? settings.themePreference ?? 'system';
            const resolvedTheme =
              nextPref === 'system'
                ? getSystemTheme()
                : data.settings.theme ?? nextPref;
            return {
              ...settings,
              ...data.settings,
              themePreference: nextPref,
              theme: resolvedTheme,
            };
          })()
        : settings;

      cancelPendingImportSync();
      setTransactions(data.transactions);
      setRules(data.rules);
      setCategories(data.categories);
      setImportHistory(nextHistory);
      setPendingImport(null);
      if (data.settings) {
        setSettings(nextSettings);
      }

      if (cloudSession) {
        runCloudSync(async () => {
          await clearAllRemoteData(cloudSession.userId);
          await upsertRemoteTransactions(cloudSession.userId, data.transactions);
          await replaceRemoteCategories(cloudSession.userId, data.categories);
          await replaceRemoteRules(cloudSession.userId, data.rules);
          await upsertRemoteImportHistory(cloudSession.userId, nextHistory);
          await saveRemoteSettings(
            cloudSession.userId,
            nextSettings,
            csvPresets,
            localMigratedAtRef.current
          );
        }, 'Failed to restore backup to Neon');
      }

      const months = Array.from(new Set(data.transactions.map((t) => t.monthKey))).sort(
        (a, b) => b.localeCompare(a)
      );
      setSelectedMonth(months[0] ?? 'ALL');
      addToast(
        'Backup restored',
        `Loaded ${data.transactions.length} transactions and ${data.rules.length} rules.`
      );
    },
    [settings, csvPresets, cloudSession, cancelPendingImportSync, runCloudSync, addToast]
  );

  const handleExportCSV = useCallback(() => {
    exportCleanedCSV(transactions);
    addToast('CSV exported', `Exported ${transactions.length} categorized transactions.`);
  }, [transactions, addToast]);

  const handleLoadMockData = useCallback(() => {
    cancelPendingImportSync();
    if (cloudSession && !cloudSession.isOnline) {
      addToast('Offline', 'Reconnect before replacing data in Neon Postgres.', 'warning');
      return;
    }

    const mockTxs = createMockTransactions();
    const latestMockMonth = mockTxs[0]?.monthKey ?? 'ALL';

    setTransactions(mockTxs);
    setRules([]);
    setCategories(DEFAULT_CATEGORIES);
    setImportHistory([]);
    setPendingImport(null);
    setCsvPresets([]);
    setSelectedMonth(latestMockMonth);

    if (cloudSession) {
      runCloudSync(async () => {
        await clearAllRemoteData(cloudSession.userId);
        await replaceRemoteCategories(cloudSession.userId, DEFAULT_CATEGORIES);
        await replaceRemoteRules(cloudSession.userId, []);
        await upsertRemoteTransactions(cloudSession.userId, mockTxs);
      }, 'Failed to load mock data');
    } else {
      clearAllStoredData();
      saveTransactions(mockTxs);
      saveRules([]);
    }

    addToast('Mock data loaded', 'Cleared previous data/rules and loaded sample months.', 'info');
  }, [cloudSession, cancelPendingImportSync, runCloudSync, addToast]);

  const handleConfirmReset = useCallback(() => {
    cancelPendingImportSync();
    if (cloudSession) {
      localMigratedAtRef.current = null;
      runCloudSync(
        () => clearAllRemoteData(cloudSession.userId),
        'Failed to reset Neon data'
      );
    } else {
      clearAllStoredData();
    }
    setTransactions([]);
    setRules(DEFAULT_RULES);
    setCategories(DEFAULT_CATEGORIES);
    setImportHistory([]);
    setPendingImport(null);
    setCsvPresets([]);
    setSettings((prev) => ({
      ...DEFAULT_SETTINGS,
      theme: prev.theme,
      themePreference: prev.themePreference ?? 'system',
      excludedCategories: [...DEFAULT_EXCLUDED_CATEGORIES],
      dismissedMatchPairs: [],
    }));
    setSelectedMonth('ALL');
    setActivePage('home');
    setResetConfirmOpen(false);
    setReviewModalOpen(true);
    addToast('Data reset', 'All transactions cleared and default rules restored.', 'info');
  }, [cloudSession, cancelPendingImportSync, runCloudSync, addToast]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] dark:bg-[#0F1420] dark:text-slate-100">
      {/* Slim Left Sidebar (Laptop >= 1024px) & Tablet Drawer */}
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={tabletMenuOpen}
        onCloseMobile={() => setTabletMenuOpen(false)}
        uncategorizedCount={uncategorizedCount}
        unassignedInvestmentsCount={unassignedInvestmentsCount}
        transactionCount={transactions.length}
        themePreference={themePreference}
        isDark={isDark}
        onCycleTheme={handleCycleTheme}
      />

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-[224px]">
        {/* Crisp Minimalist Top Bar */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/90 px-4 backdrop-blur-md sm:px-6 dark:border-[#2A3346] dark:bg-[#0F1420]/90">
          <div className="flex min-w-0 items-center gap-2.5">
            {/* Tablet drawer trigger only (hidden on mobile where BottomNav is used, and laptop where sidebar is fixed) */}
            <button
              type="button"
              onClick={() => setTabletMenuOpen(true)}
              className="hidden min-h-[44px] min-w-[44px] items-center justify-center rounded-lg p-1.5 text-[#64748B] transition hover:bg-slate-100 hover:text-[#0F172A] md:inline-flex lg:hidden dark:text-slate-400 dark:hover:bg-[#181F2E] dark:hover:text-white"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-[#0F172A] sm:text-base dark:text-white">
              {PAGE_TITLES[activePage]}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Subtle Resume Import Review button if pending import exists while modal is hidden */}
            {pendingImport && !reviewModalOpen && (
              <button
                type="button"
                onClick={() => setReviewModalOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-amber-200 bg-[#FEF3C7] px-3 text-xs font-semibold text-[#B45309] transition hover:brightness-95 md:min-h-9 dark:border-amber-800/60 dark:bg-amber-900/40 dark:text-amber-300"
              >
                <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  Resume import review ({pendingImport.items.length})
                </span>
                <span className="tabular-nums sm:hidden">
                  {pendingImport.items.length}
                </span>
              </button>
            )}

            {/* Upload CSV button (visible on BOTH desktop and mobile, >= 44px tap target on mobile) */}
            <button
              type="button"
              onClick={handleOpenUploadModal}
              aria-label="Upload CSV"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-semibold text-[#0F172A] shadow-2xs transition hover:bg-[#F8FAFC] md:min-h-9 dark:border-[#2A3346] dark:bg-[#181F2E] dark:text-slate-100 dark:hover:bg-[#2A3346]/60"
            >
              <UploadCloud className="h-4 w-4 text-[#3B82F6]" />
              <span className="hidden sm:inline">Upload</span>
            </button>

            {/* Primary + Add Button (desktop & tablet; BottomNav Add handles mobile) */}
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="hidden h-9 items-center gap-1.5 rounded-lg bg-[#3B82F6] px-3.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-600 md:inline-flex"
            >
              <Plus className="h-4 w-4" />
              Add
            </button>

            {/* Cloud session email chip & Sign out button */}
            {cloudSession && (
              <div className="ml-1 flex items-center gap-1.5 border-l border-[#E2E8F0] pl-2 dark:border-[#2A3346]">
                <span
                  title={cloudSession.email}
                  className="hidden max-w-[160px] truncate rounded-full bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#475569] sm:inline-block dark:bg-[#181F2E] dark:text-slate-300"
                >
                  {cloudSession.email}
                </span>
                <button
                  type="button"
                  onClick={() => void cloudSession.onSignOut()}
                  aria-label="Sign out"
                  title="Sign out"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#64748B] shadow-2xs transition hover:bg-[#F8FAFC] hover:text-[#0F172A] md:h-9 md:w-9 md:min-h-0 md:min-w-0 dark:border-[#2A3346] dark:bg-[#181F2E] dark:text-slate-300 dark:hover:bg-[#2A3346]/60 dark:hover:text-white"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Page Content (max 1200px, extra bottom padding on mobile for BottomNav) */}
        <main className="mx-auto w-full max-w-[1200px] flex-1 p-4 pb-24 sm:p-6 md:pb-8">
          {activePage === 'home' && (
            <HomePage
              transactions={transactions}
              categories={categories}
              selectedMonth={selectedMonth}
              availableMonths={availableMonths}
              onChangeMonth={setSelectedMonth}
              excludedCategories={settings.excludedCategories}
              isDark={isDark}
              unassignedInvestmentsCount={unassignedInvestmentsCount}
              manualMatches={manualMatches}
              onDismissMatch={handleDismissMatch}
              onDeleteManualTx={(tx) => setDeleteTargetTx(tx)}
              onOpenCategoryTransactions={handleOpenCategoryTransactions}
              onOpenUncategorized={(month) => handleJumpToUncategorized(month)}
              onOpenInvestments={() => setActivePage('investments')}
              onOpenMonthlyEntry={() => setMonthlyModalOpen(true)}
              onLoadMockData={handleLoadMockData}
              onOpenUpload={handleOpenUploadModal}
              onOpenAdd={handleOpenAddModal}
            />
          )}

          {activePage === 'investments' && (
            <InvestmentsPage
              transactions={transactions}
              holdings={investmentHoldings}
              lastUpdatedAt={portfolioUpdatedAt}
              onAssignTransaction={handleAssignInvestment}
              onUpdateHolding={handleUpdateHolding}
              onAddHolding={handleAddInvestmentHolding}
            />
          )}

          {activePage === 'transactions' && (
            <TransactionsPage
              transactions={transactions}
              categories={categories}
              filters={txFilters}
              manualMatches={manualMatches}
              onChangeFilters={setTxFilters}
              onUpdateCategory={handleUpdateTxCategory}
              onApplyAndSaveRule={handleApplyAndSaveRule}
              onUpdateNotes={handleUpdateTxNotes}
              onToggleLock={handleToggleLock}
              onEditManualTransaction={(tx) => {
                setEditingManualTx(tx);
                setManualModalOpen(true);
              }}
              onDeleteTransaction={(tx) => setDeleteTargetTx(tx)}
              onDismissMatch={handleDismissMatch}
              onOpenUpload={handleOpenUploadModal}
              onOpenAdd={handleOpenAddModal}
            />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              transactions={transactions}
              rules={rules}
              categories={categories}
              importHistory={importHistory}
              excludedCategories={settings.excludedCategories}
              themePreference={themePreference}
              isDark={isDark}
              lastBackupAt={settings.lastBackupAt}
              csvPresets={csvPresets}
              canInstallPwa={canInstallPwa}
              isPwaInstalled={isPwaInstalled}
              onInstallPwa={() => {
                void promptPwaInstall();
              }}
              onChangeThemePreference={handleChangeThemePreference}
              onChangeExcludedCategories={handleChangeExcludedCategories}
              onAddRule={handleAddRule}
              onUpdateRule={handleUpdateRule}
              onDeleteRule={handleDeleteRule}
              onMoveRule={handleMoveRule}
              onRerunRules={handleRerunRules}
              onAddCategory={handleAddCategory}
              onRenameCategory={handleRenameCategory}
              onUpdateCategoryColor={handleUpdateCategoryColor}
              onDeleteCategory={handleDeleteCategory}
              onDeleteCsvPreset={handleDeleteCsvPreset}
              onExportJSON={handleExportJSON}
              onImportJSON={handleImportJSON}
              onExportCSV={handleExportCSV}
              onOpenUpload={handleOpenUploadModal}
              onRequestReset={() => setResetConfirmOpen(true)}
              onLoadMockData={handleLoadMockData}
              onNotifyError={(title, desc) => addToast(title, desc, 'error')}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar + Floating "+" Button */}
      <BottomNav
        activePage={activePage}
        onNavigate={setActivePage}
        onOpenAddModal={handleOpenAddModal}
        uncategorizedCount={uncategorizedCount}
        unassignedInvestmentsCount={unassignedInvestmentsCount}
      />

      {/* CSV Upload Modal (Kotak 811 & Other Bank CSV) */}
      <CsvUploadModal
        open={uploadModalOpen}
        csvPresets={csvPresets}
        onClose={() => setUploadModalOpen(false)}
        onUploadKotakCSV={handleUploadKotakCSV}
        onUploadGenericCSV={handleUploadGenericCSV}
        onNotifyError={(title, desc) => addToast(title, desc, 'error')}
      />

      {/* Persisted Import Review Modal */}
      {reviewModalOpen && (
        <ImportReviewModal
          pendingImport={pendingImport}
          categories={categories}
          onAcceptItem={handleAcceptImportItem}
          onChangeItemCategory={handleChangeImportItemCategory}
          onAcceptGroup={handleAcceptImportGroup}
          onChangeGroupCategory={handleChangeImportGroupCategory}
          onAcceptAllShown={handleAcceptAllShownImport}
          onFinishImport={handleFinishImport}
          onCancelImport={handleCancelImport}
        />
      )}

      {/* Monthly Category Entry Modal */}
      <MonthlyEntryModal
        open={monthlyModalOpen}
        defaultMonth={selectedMonth}
        categories={categories}
        existingTransactions={transactions}
        onClose={() => setMonthlyModalOpen(false)}
        onSaveMonth={handleSaveMonthlyEntries}
      />

      {/* Add / Edit Manual Entry Modal */}
      <ManualEntryModal
        open={manualModalOpen}
        editingTransaction={editingManualTx}
        categories={categories}
        onClose={() => {
          setManualModalOpen(false);
          setEditingManualTx(null);
        }}
        onSave={handleSaveManualTransaction}
        onAddCategory={(name) => handleAddCategory(name)}
      />

      {/* Delete Transaction Confirmation */}
      <ConfirmModal
        open={Boolean(deleteTargetTx)}
        title="Delete transaction?"
        description={
          deleteTargetTx
            ? `Are you sure you want to remove "${deleteTargetTx.description}"? This action cannot be undone unless you restore from a JSON backup.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        onConfirm={handleConfirmDeleteTransaction}
        onCancel={() => setDeleteTargetTx(null)}
      />

      {/* Reset All Data Confirmation */}
      <ConfirmModal
        open={resetConfirmOpen}
        title="Reset all data?"
        description={
          isCloud
            ? 'This will permanently delete all imported and manual transactions, import history, saved CSV presets, pending imports, and custom categories from your Neon cloud database and restore starter Kotak rules. Export a JSON backup first if you want to keep your data.'
            : "This will permanently delete all imported and manual transactions, import history, saved CSV presets, pending imports, and custom categories from your browser's localStorage and restore starter Kotak rules. Export a JSON backup first if you want to keep your data."
        }
        confirmLabel="Reset Everything"
        destructive
        onConfirm={handleConfirmReset}
        onCancel={() => setResetConfirmOpen(false)}
      />

      {/* Toasts */}
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default App;
