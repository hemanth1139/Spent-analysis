import { LogOut, PencilLine } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import { ConfirmModal } from './components/ConfirmModal';
import { AppLogo } from './components/Logo';
import { ToastContainer } from './components/ToastContainer';
import {
  CATEGORY_COLOR_PALETTE,
  DEFAULT_CATEGORIES,
  DEFAULT_INVESTMENTS,
  DEFAULT_SETTINGS,
  getCategoryDirection,
} from './data/defaults';
import {
  clearAllRemoteData,
  deleteAllRemoteTransactions,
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
import { TransactionsPage } from './pages/TransactionsPage';
import type {
  AppBackupData,
  AppSettings,
  CategoryDef,
  InvestmentContribution,
  InvestmentHolding,
  InvestmentKind,
  PageId,
  ToastMessage,
  Transaction,
  TransactionType,
} from './types';
import { buildDemoInvestments, buildDemoTransactions } from './utils/demoData';
import { formatINR, formatMonthLabel, generateId } from './utils/format';
import {
  clearAllStoredData,
  downloadFile,
  loadCategories,
  loadInvestments,
  loadSettings,
  loadTransactions,
  saveCategories,
  saveInvestments,
  saveSettings,
  saveTransactions,
} from './utils/storage';

const NAV_LINKS: Array<{ id: PageId; label: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'monthly', label: 'Entry' },
  { id: 'transactions', label: 'Transactions' },
  { id: 'investments', label: 'Invest' },
  { id: 'settings', label: 'Settings' },
];

const LEDGER_WIPE_KEY = 'kotak-ledger-ledger-wipe-v1';

function readLedgerWipeFlag(cloudSession?: CloudSessionProps): boolean {
  if (cloudSession) return cloudSession.initialData.ledgerWipeV1;
  try {
    return localStorage.getItem(LEDGER_WIPE_KEY) === '1';
  } catch {
    return false;
  }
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

  const ledgerWipeDoneRef = useRef<boolean>(readLedgerWipeFlag(cloudSession));

  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    // One-time wipe: legacy monthly totals are dropped for the ledger model.
    if (!readLedgerWipeFlag(cloudSession)) return [];
    return cloudSession
      ? cloudSession.initialData.transactions
      : loadTransactions();
  });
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
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [monthlyDirty, setMonthlyDirty] = useState(false);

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

  // Guarded navigation: warn before leaving Monthly Entry with unsaved amounts
  const navigate = useCallback(
    (page: PageId) => {
      if (page !== 'monthly' && activePage === 'monthly' && monthlyDirty) {
        const ok = window.confirm(
          'You have unsaved changes on Monthly Entry. Leave this page and discard them?'
        );
        if (!ok) return;
      }
      setActivePage(page);
    },
    [activePage, monthlyDirty]
  );

  // Warn on tab close / reload while monthly entry has unsaved changes
  useEffect(() => {
    if (!monthlyDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [monthlyDirty]);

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
      const excludeFromSpendCategoryIds = nextCategories
        .filter((c) => c.excludeFromSpend)
        .map((c) => c.id);
      const categoryDirections: Record<string, TransactionType> = {};
      for (const c of nextCategories) {
        categoryDirections[c.id] = getCategoryDirection(c);
      }
      runCloudSync(
        () =>
          saveRemoteSettings(
            cloudSession.userId,
            nextSettings,
            {
              investments: nextInvestments,
              hiddenCategoryIds,
              excludeFromSpendCategoryIds,
              includeWealthInSpent: nextSettings.includeWealthInSpent === true,
              categoryDirections,
              ledgerWipeV1: ledgerWipeDoneRef.current || undefined,
            },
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

  // Theme is locked to dark — the app only ships the black & gold look.
  const isDark = true;

  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((tx) => {
      if (/^\d{4}-\d{2}$/.test(tx.monthKey)) set.add(tx.monthKey);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  // Save one month's category totals (one record per category per month)
  const handleSaveMonth = useCallback(
    (
      monthKey: string,
      entries: Array<{ category: string; amount: number; type: TransactionType }>
    ) => {
      const nowIso = new Date().toISOString();
      // Only replace monthly-total rows — ledger transactions are untouched.
      const isMonthlyTx = (tx: Transaction) => tx.id.startsWith('monthly|');
      const existingMonthIds = transactions
        .filter((tx) => tx.monthKey === monthKey && isMonthlyTx(tx))
        .map((tx) => tx.id);

      const newMonthTxs: Transaction[] = entries.map((entry) => ({
        id: `monthly|${monthKey}|${entry.category}`,
        date: `${monthKey}-01`,
        monthKey,
        amount: entry.amount,
        type: entry.type,
        category: entry.category,
        createdAt: nowIso,
      }));

      const newIds = new Set(newMonthTxs.map((tx) => tx.id));
      const removedIds = existingMonthIds.filter((id) => !newIds.has(id));

      setTransactions((prev) => [
        ...prev.filter((tx) => !(tx.monthKey === monthKey && isMonthlyTx(tx))),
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

  // One-time wipe: clear legacy monthly totals when the ledger model shipped.
  // Transactions were already initialized empty above when the flag is unset.
  const wipeCheckedRef = useRef(false);
  useEffect(() => {
    if (wipeCheckedRef.current) return;
    wipeCheckedRef.current = true;
    if (ledgerWipeDoneRef.current) return;

    ledgerWipeDoneRef.current = true;
    try {
      localStorage.setItem(LEDGER_WIPE_KEY, '1');
    } catch {
      /* ignore */
    }

    if (cloudSession) {
      const hiddenCategoryIds = categories.filter((c) => c.hidden).map((c) => c.id);
      const excludeFromSpendCategoryIds = categories
        .filter((c) => c.excludeFromSpend)
        .map((c) => c.id);
      const categoryDirections: Record<string, TransactionType> = {};
      for (const c of categories) {
        categoryDirections[c.id] = getCategoryDirection(c);
      }
      runCloudSync(async () => {
        await deleteAllRemoteTransactions(cloudSession.userId);
        await saveRemoteSettings(
          cloudSession.userId,
          settings,
          {
            investments,
            hiddenCategoryIds,
            excludeFromSpendCategoryIds,
            includeWealthInSpent: settings.includeWealthInSpent === true,
            categoryDirections,
            ledgerWipeV1: true,
          },
          cloudSession.initialData.localMigratedAt ?? null
        );
      }, 'Failed to clear old monthly totals');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ledger (individual transaction) actions
  const handleSaveTransaction = useCallback(
    (tx: Transaction) => {
      const isNew = !transactions.some((t) => t.id === tx.id);
      setTransactions((prev) =>
        isNew ? [...prev, tx] : prev.map((t) => (t.id === tx.id ? tx : t))
      );
      if (cloudSession) {
        runCloudSync(
          () => upsertRemoteTransactions(cloudSession.userId, [tx]),
          'Failed to save transaction'
        );
      }
      addToast(isNew ? 'Transaction added' : 'Transaction updated', tx.category);
    },
    [transactions, cloudSession, runCloudSync, addToast]
  );

  const handleDeleteTransaction = useCallback(
    (txId: string) => {
      const target = transactions.find((t) => t.id === txId);
      setTransactions((prev) => prev.filter((t) => t.id !== txId));
      if (cloudSession) {
        runCloudSync(
          () => deleteRemoteTransaction(cloudSession.userId, txId),
          'Failed to delete transaction'
        );
      }
      addToast('Transaction deleted', target?.description || target?.category, 'info');
    },
    [transactions, cloudSession, runCloudSync, addToast]
  );

  // Investments actions
  const handleAddInvestment = useCallback(
    (name: string, kind: InvestmentKind, amount: number, date?: string) => {
      const newItem: InvestmentHolding = {
        id: generateId(kind),
        name,
        kind,
        amount,
        createdAt: new Date().toISOString(),
        date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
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

  const handleAddContribution = useCallback(
    (holdingId: string, amount: number, date: string) => {
      const target = investments.find((i) => i.id === holdingId);
      if (!target || !Number.isFinite(amount) || amount <= 0) return;
      const contribution: InvestmentContribution = {
        id: generateId('contrib'),
        date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10),
        amount,
      };
      const next = investments.map((item) =>
        item.id === holdingId
          ? {
              ...item,
              amount: item.amount + amount,
              contributions: [...(item.contributions ?? []), contribution],
            }
          : item
      );
      setInvestments(next);
      saveExtraToCloud(settings, next, categories);
      addToast('Contribution added', `${target.name} +${formatINR(amount, { noDecimals: true })}`);
    },
    [investments, settings, categories, saveExtraToCloud, addToast]
  );

  const handleUpdateContribution = useCallback(
    (holdingId: string, contribId: string, amount: number, date: string) => {
      const target = investments.find((i) => i.id === holdingId);
      if (!target) return;
      const old = target.contributions?.find((c) => c.id === contribId);
      if (!old || !Number.isFinite(amount) || amount <= 0) return;
      const diff = amount - old.amount;
      const next = investments.map((item) =>
        item.id === holdingId
          ? {
              ...item,
              amount: Math.max(0, item.amount + diff),
              contributions: (item.contributions ?? []).map((c) =>
                c.id === contribId
                  ? { ...c, amount, date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : c.date }
                  : c
              ),
            }
          : item
      );
      setInvestments(next);
      saveExtraToCloud(settings, next, categories);
      addToast('Contribution updated', target.name);
    },
    [investments, settings, categories, saveExtraToCloud, addToast]
  );

  const handleDeleteContribution = useCallback(
    (holdingId: string, contribId: string) => {
      const target = investments.find((i) => i.id === holdingId);
      const contrib = target?.contributions?.find((c) => c.id === contribId);
      if (!target || !contrib) return;
      const next = investments.map((item) =>
        item.id === holdingId
          ? {
              ...item,
              amount: Math.max(0, item.amount - contrib.amount),
              contributions: (item.contributions ?? []).filter(
                (c) => c.id !== contribId
              ),
            }
          : item
      );
      setInvestments(next);
      saveExtraToCloud(settings, next, categories);
      addToast('Contribution removed', target.name);
    },
    [investments, settings, categories, saveExtraToCloud, addToast]
  );

  // Sync an investment amount into a month's "Investments" spending category
  const handleSyncInvestmentMonth = useCallback(
    (monthKey: string, amount: number) => {
      if (!/^\d{4}-\d{2}$/.test(monthKey) || !Number.isFinite(amount) || amount <= 0) return;
      const investCatName =
        categories.find((c) => c.id === 'cat-exp-investments' || c.name === 'Investments')
          ?.name ?? 'Investments';
      const txId = `monthly|${monthKey}|${investCatName}`;
      const existing = transactions.find((tx) => tx.id === txId);
      const nowIso = new Date().toISOString();
      const nextTx: Transaction = {
        id: txId,
        date: `${monthKey}-01`,
        monthKey,
        amount: (existing?.amount ?? 0) + amount,
        type: 'DR',
        category: investCatName,
        createdAt: existing?.createdAt ?? nowIso,
      };
      setTransactions((prev) => [
        ...prev.filter((tx) => tx.id !== txId),
        nextTx,
      ]);
      if (cloudSession) {
        runCloudSync(
          () => upsertRemoteTransactions(cloudSession.userId, [nextTx]),
          'Failed to sync investment to month'
        );
      }
    },
    [categories, transactions, cloudSession, runCloudSync]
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

  const handleUpdateCategoryColor = useCallback(
    (categoryId: string, color: string) => {
      if (!color) return;
      const nextCats = categories.map((c) =>
        c.id === categoryId ? { ...c, color } : c
      );
      setCategories(nextCats);
      if (cloudSession) {
        runCloudSync(
          () => replaceRemoteCategories(cloudSession.userId, nextCats),
          'Failed to update category color'
        );
      }
    },
    [categories, cloudSession, runCloudSync]
  );

  const handleToggleCategoryExcludeFromSpend = useCallback(
    (categoryId: string) => {
      const target = categories.find((c) => c.id === categoryId);
      if (!target) return;
      const nextCats = categories.map((c) =>
        c.id === categoryId
          ? { ...c, excludeFromSpend: !c.excludeFromSpend }
          : c
      );
      setCategories(nextCats);
      saveExtraToCloud(settings, investments, nextCats);
      addToast(
        target.excludeFromSpend
          ? 'Counts as spending'
          : 'Excluded from spending',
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
    link.download = `rupeelog-export-${exportedAt.slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('Data exported', 'Downloaded JSON backup.');
  }, [transactions, categories, investments, settings, addToast]);

  const handleExportMonthlyCSV = useCallback(() => {
    const WEALTH_CATS = new Set(['Investments', 'Insurance & LIC']);
    const excludedCatNames = new Set(
      categories.filter((c) => c.excludeFromSpend).map((c) => c.name)
    );
    const monthSet = new Set<string>();
    for (const tx of transactions) {
      if (/^\d{4}-\d{2}$/.test(tx.monthKey)) monthSet.add(tx.monthKey);
    }
    const months = Array.from(monthSet).sort();

    const escapeCSV = (v: string | number) => {
      const s = String(v);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const rows: string[] = [
      ['Month', 'Received', 'Total Spent', 'True Spending', 'Left Over'].join(','),
    ];
    for (const mk of months) {
      let received = 0;
      let totalSpent = 0;
      let trueSpent = 0;
      for (const tx of transactions) {
        if (tx.monthKey !== mk) continue;
        if (tx.type === 'CR' || tx.category === 'Income / Credits') {
          received += tx.amount;
        } else if (tx.type === 'DR') {
          totalSpent += tx.amount;
          if (
            !WEALTH_CATS.has(tx.category) &&
            !excludedCatNames.has(tx.category)
          ) {
            trueSpent += tx.amount;
          }
        }
      }
      rows.push(
        [
          formatMonthLabel(mk),
          received.toFixed(2),
          totalSpent.toFixed(2),
          trueSpent.toFixed(2),
          (received - trueSpent).toFixed(2),
        ]
          .map(escapeCSV)
          .join(',')
      );
    }

    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadFile(
      rows.join('\n'),
      `rupeelog-monthly-summary-${dateStamp}.csv`,
      'text/csv;charset=utf-8;'
    );
    addToast('Summary exported', 'Downloaded monthly summary CSV.');
  }, [transactions, categories, addToast]);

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
        const excludeFromSpendCategoryIds = nextCats
          .filter((c) => c.excludeFromSpend)
          .map((c) => c.id);
        runCloudSync(async () => {
          await clearAllRemoteData(cloudSession.userId);
          await replaceRemoteCategories(cloudSession.userId, nextCats);
          if (nextTxs.length > 0) {
            await upsertRemoteTransactions(cloudSession.userId, nextTxs);
          }
          await saveRemoteSettings(
            cloudSession.userId,
            settings,
            {
              investments: nextInvs,
              hiddenCategoryIds,
              excludeFromSpendCategoryIds,
              includeWealthInSpent: settings.includeWealthInSpent === true,
            },
            cloudSession.initialData.localMigratedAt ?? null
          );
        }, 'Failed to import data');
      }

      addToast('Data imported', `Loaded ${nextTxs.length} entries.`);
    },
    [categories, investments, settings, cloudSession, runCloudSync, addToast]
  );

  const handleLoadDemoData = useCallback(() => {
    const demoTxs = buildDemoTransactions();
    const demoInvs = buildDemoInvestments();
    setTransactions(demoTxs);
    setInvestments(demoInvs);
    const months = Array.from(new Set(demoTxs.map((t) => t.monthKey))).sort((a, b) =>
      b.localeCompare(a)
    );
    setSelectedMonth(months[0] ?? 'ALL');
    setDemoConfirmOpen(false);

    if (cloudSession) {
      const hiddenCategoryIds = categories.filter((c) => c.hidden).map((c) => c.id);
      const excludeFromSpendCategoryIds = categories
        .filter((c) => c.excludeFromSpend)
        .map((c) => c.id);
      runCloudSync(async () => {
        await clearAllRemoteData(cloudSession.userId);
        await replaceRemoteCategories(cloudSession.userId, categories);
        await upsertRemoteTransactions(cloudSession.userId, demoTxs);
        await saveRemoteSettings(
          cloudSession.userId,
          settings,
          {
            investments: demoInvs,
            hiddenCategoryIds,
            excludeFromSpendCategoryIds,
            includeWealthInSpent: settings.includeWealthInSpent === true,
          },
          cloudSession.initialData.localMigratedAt ?? null
        );
      }, 'Failed to load demo data');
    }

    addToast('Demo data loaded', '3 months of sample entries added.');
  }, [categories, settings, cloudSession, runCloudSync, addToast]);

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
    <div className="min-h-screen bg-[#0C0B09] text-slate-100">
      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-20 border-b border-[#2B261C] bg-[#0C0B09]/90 backdrop-blur-md">
          <div className="flex h-16 items-center gap-3 px-4 sm:px-6">
            <div className="flex items-center gap-2.5">
              <AppLogo className="h-8 w-8 shrink-0 rounded-lg" />
              <span className="text-sm font-bold tracking-tight text-white">
                RupeeLog
              </span>
            </div>

            <nav
              className="ml-2 hidden items-center gap-1 md:flex"
              aria-label="Main navigation"
            >
              {NAV_LINKS.map((link) => {
                const isActive = activePage === link.id;
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => navigate(link.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`rounded-lg px-3 py-1.5 text-[13px] transition ${
                      isActive
                        ? 'bg-[#E7C86A]/15 font-semibold text-[#E7C86A]'
                        : 'font-medium text-slate-400 hover:bg-[#2B261C]/50 hover:text-slate-100'
                    }`}
                  >
                    {link.label}
                  </button>
                );
              })}
            </nav>

            <div className="ml-auto flex items-center gap-2">
              {activePage === 'home' && (
                <>
                  <select
                    aria-label="Select month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="h-9 max-w-[7.5rem] rounded-lg border border-[#2B261C] bg-[#16140F] px-2 text-xs font-semibold text-slate-100 outline-none transition focus:border-[#E7C86A] sm:max-w-none sm:px-2.5"
                  >
                    <option value="ALL">All Time</option>
                    {availableMonths.map((m) => (
                      <option key={m} value={m}>
                        {formatMonthLabel(m)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => navigate('monthly')}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#E7C86A] px-3 text-xs font-semibold text-[#1C1503] shadow-xs transition hover:bg-[#F0D78C]"
                  >
                    <PencilLine className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Edit month</span>
                    <span className="sm:hidden">Edit</span>
                  </button>
                </>
              )}

              {cloudSession && (
                <>
                  <span
                    title={cloudSession.email}
                    className="hidden max-w-[180px] truncate rounded-full bg-[#16140F] px-2.5 py-1 text-[11px] font-medium text-slate-300 sm:inline-block"
                  >
                    {cloudSession.email}
                  </span>
                  <button
                    type="button"
                    onClick={() => void cloudSession.onSignOut()}
                    aria-label="Sign out"
                    title="Sign out"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#2B261C] bg-[#16140F] text-slate-300 transition hover:bg-[#2B261C]/60 hover:text-white md:h-9 md:w-9 md:min-h-0 md:min-w-0"
                  >
                    <LogOut className="h-4 w-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="w-full flex-1 p-4 pb-24 sm:p-6 md:pb-8">
          {activePage === 'home' && (
            <HomePage
              transactions={transactions}
              categories={categories}
              investments={investments}
              selectedMonth={selectedMonth}
              availableMonths={availableMonths}
              onChangeMonth={setSelectedMonth}
              isDark={isDark}
              includeWealthInSpent={settings.includeWealthInSpent === true}
              onToggleWealthInSpent={() => {
                const nextSettings: AppSettings = {
                  ...settings,
                  includeWealthInSpent: !(settings.includeWealthInSpent === true),
                };
                setSettings(nextSettings);
                saveExtraToCloud(nextSettings, investments, categories);
              }}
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
              onDirtyChange={setMonthlyDirty}
            />
          )}

          {activePage === 'transactions' && (
            <TransactionsPage
              transactions={transactions}
              categories={categories}
              onSaveTransaction={handleSaveTransaction}
              onDeleteTransaction={handleDeleteTransaction}
            />
          )}

          {activePage === 'investments' && (
            <InvestmentsPage
              investments={investments}
              onAddInvestment={handleAddInvestment}
              onUpdateInvestment={handleUpdateInvestment}
              onDeleteInvestment={handleDeleteInvestment}
              onAddContribution={handleAddContribution}
              onUpdateContribution={handleUpdateContribution}
              onDeleteContribution={handleDeleteContribution}
              onSyncToMonth={handleSyncInvestmentMonth}
            />
          )}

          {activePage === 'settings' && (
            <SettingsPage
              categories={categories}
              onAddCategory={handleAddCategory}
              onRenameCategory={handleRenameCategory}
              onToggleHideCategory={handleToggleHideCategory}
              onUpdateCategoryColor={handleUpdateCategoryColor}
              onToggleCategoryExcludeFromSpend={
                handleToggleCategoryExcludeFromSpend
              }
              onExportData={handleExportData}
              onExportMonthlyCSV={handleExportMonthlyCSV}
              onImportData={handleImportData}
              onRequestReset={() => setResetConfirmOpen(true)}
              onLoadDemoData={() => setDemoConfirmOpen(true)}
              onNotifyError={(title, desc) => addToast(title, desc, 'error')}
            />
          )}
        </main>
      </div>

      <BottomNav activePage={activePage} onNavigate={navigate} />

      <ConfirmModal
        open={demoConfirmOpen}
        title="Load demo data?"
        description="This replaces your current monthly entries and investments with 3 months of sample data so you can explore the dashboard. Export a backup first if needed."
        confirmLabel="Load demo data"
        destructive
        onConfirm={handleLoadDemoData}
        onCancel={() => setDemoConfirmOpen(false)}
      />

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
