import { LogOut, Menu } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { ConfirmModal } from './components/ConfirmModal';
import { Sidebar } from './components/Sidebar';
import { ToastContainer } from './components/ToastContainer';
import {
  CATEGORY_COLOR_PALETTE,
  DEFAULT_CATEGORIES,
  DEFAULT_INVESTMENTS,
  DEFAULT_SETTINGS,
} from './data/defaults';
import {
  clearAllRemoteData,
  deleteRemoteTransaction,
  replaceRemoteCategories,
  saveRemoteSettings,
  upsertRemoteTransactions,
  type RemoteUserData,
} from './lib/neonRepo';
import { HomePage } from './pages/HomePage';
import { InvestmentsPage } from './pages/InvestmentsPage';
import { MonthlyEntryPage } from './pages/MonthlyEntryPage';
import { SettingsPage } from './pages/SettingsPage';
import type {
  AppBackupData,
  AppSettings,
  CategoryDef,
  InvestmentHolding,
  InvestmentKind,
  PageId,
  ThemePreference,
  ToastMessage,
  Transaction,
  TransactionType,
} from './types';
import { generateId } from './utils/format';
import {
  clearAllStoredData,
  loadCategories,
  loadInvestments,
  loadSettings,
  loadTransactions,
  saveCategories,
  saveInvestments,
  saveSettings,
  saveTransactions,
} from './utils/storage';

const PAGE_TITLES: Record<PageId, string> = {
  home: 'Home',
  monthly: 'Monthly Entry',
  investments: 'Investments',
  settings: 'Settings',
};

const THEME_CYCLE_ORDER: ThemePreference[] = ['system', 'light', 'dark'];

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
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

  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    cloudSession ? cloudSession.initialData.transactions : loadTransactions()
  );
  const [categories, setCategories] = useState<CategoryDef[]>(() =>
    cloudSession ? cloudSession.initialData.categories : loadCategories()
  );
  const [investments, setInvestments] = useState<InvestmentHolding[]>(() =>
    cloudSession ? cloudSession.initialData.investments : loadInvestments()
  );
  const [settings, setSettings] = useState<AppSettings>(() =>
    cloudSession ? cloudSession.initialData.settings : loadSettings()
  );

  const [activePage, setActivePage] = useState<PageId>('home');
  const [tabletMenuOpen, setTabletMenuOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const txs = cloudSession ? cloudSession.initialData.transactions : loadTransactions();
    if (txs.length === 0) return 'ALL';
    const months = Array.from(new Set(txs.map((t) => t.monthKey))).sort((a, b) =>
      b.localeCompare(a)
    );
    return months[0] ?? 'ALL';
  });

  const addToast = useCallback(
    (
      title: string,
      description?: string,
      variant: ToastMessage['variant'] = 'success'
    ) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev, { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const runCloudSync = useCallback(
    (op: () => Promise<void>, errorContext: string) => {
      if (!cloudSession) return;
      if (!cloudSession.isOnline) {
        const msg = 'You are offline. Reconnect to sync changes to Neon Postgres.';
        cloudSession.onSyncError(msg);
        addToast('Offline', msg, 'warning');
        return;
      }
      void op()
        .then(() => {
          cloudSession.onClearSyncError();
        })
        .catch((err) => {
          const detail = err instanceof Error ? err.message : String(err);
          const msg = `${errorContext}: ${detail}`;
          cloudSession.onSyncError(msg);
          addToast('Sync error', msg, 'error');
        });
    },
    [cloudSession, addToast]
  );

  const saveExtraToCloud = useCallback(
    (
      nextSettings: AppSettings,
      nextInvestments: InvestmentHolding[],
      nextCategories: CategoryDef[]
    ) => {
      if (!cloudSession) return;
      const hiddenCategoryIds = nextCategories.filter((c) => c.hidden).map((c) => c.id);
      runCloudSync(
        () =>
          saveRemoteSettings(
            cloudSession.userId,
            nextSettings,
            { investments: nextInvestments, hiddenCategoryIds },
            cloudSession.initialData.localMigratedAt ?? null
          ),
        'Failed to save settings'
      );
    },
    [cloudSession, runCloudSync]
  );

  // Persist to localStorage in offline/local mode
  useEffect(() => {
    if (!isCloud) saveTransactions(transactions);
  }, [transactions, isCloud]);

  useEffect(() => {
    if (!isCloud) saveCategories(categories);
  }, [categories, isCloud]);

  useEffect(() => {
    if (!isCloud) saveInvestments(investments);
  }, [investments, isCloud]);

  useEffect(() => {
    if (!isCloud) saveSettings(settings);
  }, [settings, isCloud]);

  // Theme resolution
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(getSystemTheme);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) =>
      setSystemTheme(e.matches ? 'dark' : 'light');
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const themePreference: ThemePreference =
    settings.themePreference ?? settings.theme ?? 'system';
  const isDark =
    themePreference === 'dark' ||
    (themePreference === 'system' && systemTheme === 'dark');

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [isDark]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((tx) => {
      if (/^\d{4}-\d{2}$/.test(tx.monthKey)) set.add(tx.monthKey);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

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
      saveExtraToCloud(nextSettings, investments, categories);
    },
    [settings, investments, categories, saveExtraToCloud]
  );

  const handleCycleTheme = useCallback(() => {
    const idx = THEME_CYCLE_ORDER.indexOf(themePreference);
    const nextPref = THEME_CYCLE_ORDER[(idx + 1) % THEME_CYCLE_ORDER.length];
    handleChangeThemePreference(nextPref);
  }, [themePreference, handleChangeThemePreference]);

  // Save one month's category totals (one record per category per month)
  const handleSaveMonth = useCallback(
    (
      monthKey: string,
      entries: Array<{ category: string; amount: number; type: TransactionType }>
    ) => {
      const nowIso = new Date().toISOString();
      const existingMonthIds = transactions
        .filter((tx) => tx.monthKey === monthKey)
        .map((tx) => tx.id);

      const newMonthTxs: Transaction[] = entries.map((entry) => ({
        id: `monthly|${monthKey}|${entry.category}`,
        date: `${monthKey}-01`,
        monthKey,
        description: 'Monthly entry',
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

      const newIds = new Set(newMonthTxs.map((tx) => tx.id));
      const removedIds = existingMonthIds.filter((id) => !newIds.has(id));

      setTransactions((prev) => [
        ...prev.filter((tx) => tx.monthKey !== monthKey),
        ...newMonthTxs,
      ]);
      setSelectedMonth(monthKey);
      setActivePage('home');

      if (cloudSession) {
        runCloudSync(async () => {
          if (newMonthTxs.length > 0) {
            await upsertRemoteTransactions(cloudSession.userId, newMonthTxs);
          }
          for (const id of removedIds) {
            await deleteRemoteTransaction(cloudSession.userId, id);
          }
        }, 'Failed to save month');
      }

      addToast('Month saved', `Saved ${entries.length} entries for ${monthKey}.`);
    },
    [transactions, cloudSession, runCloudSync, addToast]
  );

  // Investments actions
  const handleAddInvestment = useCallback(
    (name: string, kind: InvestmentKind, amount: number) => {
      const newItem: InvestmentHolding = {
        id: generateId(kind),
        name,
        kind,
        amount,
        createdAt: new Date().toISOString(),
      };
      const next = [...investments, newItem];
      setInvestments(next);
      saveExtraToCloud(settings, next, categories);
      addToast('Investment added', name);
    },
    [investments, settings, categories, saveExtraToCloud, addToast]
  );

  const handleUpdateInvestment = useCallback(
    (id: string, name: string, amount: number) => {
      const next = investments.map((item) =>
        item.id === id ? { ...item, name, amount } : item
      );
      setInvestments(next);
      saveExtraToCloud(settings, next, categories);
      addToast('Investment updated', name);
    },
    [investments, settings, categories, saveExtraToCloud, addToast]
  );

  const handleDeleteInvestment = useCallback(
    (id: string) => {
      const target = investments.find((i) => i.id === id);
      const next = investments.filter((item) => item.id !== id);
      setInvestments(next);
      saveExtraToCloud(settings, next, categories);
      addToast('Investment removed', target?.name);
    },
    [investments, settings, categories, saveExtraToCloud, addToast]
  );

  // Categories actions (add, rename, hide without losing old data)
  const handleAddCategory = useCallback(
    (name: string, color?: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
        addToast('Category exists', `"${trimmed}" already exists.`, 'warning');
        return;
      }
      const nextCat: CategoryDef = {
        id: generateId('cat'),
        name: trimmed,
        color:
          color ||
          CATEGORY_COLOR_PALETTE[categories.length % CATEGORY_COLOR_PALETTE.length],
      };
      const nextCats = [...categories, nextCat];
      setCategories(nextCats);
      if (cloudSession) {
        runCloudSync(
          () => replaceRemoteCategories(cloudSession.userId, nextCats),
          'Failed to save category'
        );
      }
      addToast('Category added', trimmed);
    },
    [categories, cloudSession, runCloudSync, addToast]
  );

  const handleRenameCategory = useCallback(
    (categoryId: string, newName: string) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      const target = categories.find((c) => c.id === categoryId);
      if (!target || target.name === trimmed) return;

      const oldName = target.name;
      const nextCats = categories.map((c) =>
        c.id === categoryId ? { ...c, name: trimmed } : c
      );
      const updatedTxs: Transaction[] = [];
      const nextTxs = transactions.map((tx) => {
        if (tx.category !== oldName) return tx;
        const updated: Transaction = {
          ...tx,
          category: trimmed,
          merchant: trimmed,
        };
        updatedTxs.push(updated);
        return updated;
      });

      setCategories(nextCats);
      setTransactions(nextTxs);

      if (cloudSession) {
        runCloudSync(async () => {
          await replaceRemoteCategories(cloudSession.userId, nextCats);
          if (updatedTxs.length > 0) {
            await upsertRemoteTransactions(cloudSession.userId, updatedTxs);
          }
        }, 'Failed to rename category');
      }
      addToast('Category renamed', `${oldName} → ${trimmed}`);
    },
    [categories, transactions, cloudSession, runCloudSync, addToast]
  );

  const handleToggleHideCategory = useCallback(
    (categoryId: string) => {
      const target = categories.find((c) => c.id === categoryId);
      if (!target) return;
      const nextCats = categories.map((c) =>
        c.id === categoryId ? { ...c, hidden: !c.hidden } : c
      );
      setCategories(nextCats);
      saveExtraToCloud(settings, investments, nextCats);
      addToast(
        target.hidden ? 'Category shown' : 'Category hidden',
        target.name,
        'info'
      );
    },
    [categories, settings, investments, saveExtraToCloud, addToast]
  );

  // Export / Import / Reset
  const handleExportData = useCallback(() => {
    const exportedAt = new Date().toISOString();
    const payload: AppBackupData = {
      version: 2,
      exportedAt,
      transactions,
      categories,
      investments,
      settings,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `kotak-ledger-export-${exportedAt.slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('Data exported', 'Downloaded JSON backup.');
  }, [transactions, categories, investments, settings, addToast]);

  const handleImportData = useCallback(
    (data: AppBackupData) => {
      const nextCats =
        Array.isArray(data.categories) && data.categories.length > 0
          ? data.categories
          : categories;
      const nextInvs =
        Array.isArray(data.investments) ? data.investments : investments;
      const nextTxs = Array.isArray(data.transactions) ? data.transactions : [];

      setTransactions(nextTxs);
      setCategories(nextCats);
      setInvestments(nextInvs);

      const months = Array.from(new Set(nextTxs.map((t) => t.monthKey))).sort((a, b) =>
        b.localeCompare(a)
      );
      setSelectedMonth(months[0] ?? 'ALL');

      if (cloudSession) {
        const hiddenCategoryIds = nextCats.filter((c) => c.hidden).map((c) => c.id);
        runCloudSync(async () => {
          await clearAllRemoteData(cloudSession.userId);
          await replaceRemoteCategories(cloudSession.userId, nextCats);
          if (nextTxs.length > 0) {
            await upsertRemoteTransactions(cloudSession.userId, nextTxs);
          }
          await saveRemoteSettings(
            cloudSession.userId,
            settings,
            { investments: nextInvs, hiddenCategoryIds },
            cloudSession.initialData.localMigratedAt ?? null
          );
        }, 'Failed to import data');
      }

      addToast('Data imported', `Loaded ${nextTxs.length} entries.`);
    },
    [categories, investments, settings, cloudSession, runCloudSync, addToast]
  );

  const handleConfirmReset = useCallback(() => {
    setTransactions([]);
    setCategories(DEFAULT_CATEGORIES);
    setInvestments(DEFAULT_INVESTMENTS);
    setSelectedMonth('ALL');
    setResetConfirmOpen(false);

    if (cloudSession) {
      runCloudSync(async () => {
        await clearAllRemoteData(cloudSession.userId);
        await replaceRemoteCategories(cloudSession.userId, DEFAULT_CATEGORIES);
        await saveRemoteSettings(
          cloudSession.userId,
          DEFAULT_SETTINGS,
          { investments: DEFAULT_INVESTMENTS, hiddenCategoryIds: [] },
          null
        );
      }, 'Failed to reset cloud data');
    } else {
      clearAllStoredData();
    }

    addToast('Data reset', 'All monthly entries cleared.', 'info');
  }, [cloudSession, runCloudSync, addToast]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] dark:bg-[#0F1420] dark:text-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        mobileOpen={tabletMenuOpen}
        onCloseMobile={() => setTabletMenuOpen(false)}
        monthCount={availableMonths.length}
        themePreference={themePreference}
        isDark={isDark}
        onCycleTheme={handleCycleTheme}
      />

      <div className="flex min-h-screen flex-col lg:pl-[224px]">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-[#E2E8F0] bg-white/90 px-4 backdrop-blur-md sm:px-6 dark:border-[#2A3346] dark:bg-[#0F1420]/90">
          <div className="flex min-w-0 items-center gap-2.5">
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

          {cloudSession && (
            <div className="flex items-center gap-2">
              <span
                title={cloudSession.email}
                className="hidden max-w-[180px] truncate rounded-full bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-medium text-[#475569] sm:inline-block dark:bg-[#181F2E] dark:text-slate-300"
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
        </header>

        <main className="mx-auto w-full max-w-[1200px] flex-1 p-4 pb-24 sm:p-6 md:pb-8">
          {activePage === 'home' && (
            <HomePage
              transactions={transactions}
              categories={categories}
              investments={investments}
              selectedMonth={selectedMonth}
              availableMonths={availableMonths}
              onChangeMonth={setSelectedMonth}
              isDark={isDark}
              onOpenMonthlyEntry={() => setActivePage('monthly')}
              onOpenInvestments={() => setActivePage('investments')}
            />
          )}

          {activePage === 'monthly' && (
            <MonthlyEntryPage
              categories={categories}
              transactions={transactions}
              initialMonth={selectedMonth !== 'ALL' ? selectedMonth : undefined}
              onSaveMonth={handleSaveMonth}
            />
          )}

          {activePage === 'investments' && (
            <InvestmentsPage
              investments={investments}
              onAddInvestment={handleAddInvestment}
              onUpdateInvestment={handleUpdateInvestment}
              onDeleteInvestment={handleDeleteInvestment}
            />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              categories={categories}
              themePreference={themePreference}
              onChangeThemePreference={handleChangeThemePreference}
              onAddCategory={handleAddCategory}
              onRenameCategory={handleRenameCategory}
              onToggleHideCategory={handleToggleHideCategory}
              onExportData={handleExportData}
              onImportData={handleImportData}
              onRequestReset={() => setResetConfirmOpen(true)}
              onNotifyError={(title, desc) => addToast(title, desc, 'error')}
            />
          )}
        </main>
      </div>

      <BottomNav activePage={activePage} onNavigate={setActivePage} />

      <ConfirmModal
        open={resetConfirmOpen}
        title="Reset all data?"
        description="This will permanently clear all your saved monthly entries and restore default categories. Export your data first if you want a backup."
        confirmLabel="Reset data"
        destructive
        onConfirm={handleConfirmReset}
        onCancel={() => setResetConfirmOpen(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
export default App;
