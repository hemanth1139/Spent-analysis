import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmModal } from './components/ConfirmModal';
import { ResponsiveShell } from './components/layout/ResponsiveShell';
import { ToastContainer } from './components/ToastContainer';
import {
  CATEGORY_COLOR_PALETTE,
  DEFAULT_CATEGORIES,
  DEFAULT_INVESTMENTS,
} from './data/defaults';
import { buildExtraPayload, postDataAction, type LoadedRemoteData } from './lib/apiData';
import { HomePage } from './pages/HomePage';
import { InvestmentsPage } from './pages/InvestmentsPage';
import { MonthlyEntryPage } from './pages/MonthlyEntryPage';
import { SettingsPage } from './pages/SettingsPage';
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
import {
  formatINR,
  formatMonthLabel,
  generateId,
  setNumberFormatLocale,
} from './utils/format';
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

const LEDGER_WIPE_KEY = 'kotak-ledger-ledger-wipe-v1';

function readLedgerWipeFlag(): boolean {
  try {
    return localStorage.getItem(LEDGER_WIPE_KEY) === '1';
  } catch {
    return false;
  }
}

export interface AccountSessionProps {
  email: string;
  onSignOut: () => void;
}

interface AppProps {
  accountSession?: AccountSessionProps;
  initialData?: LoadedRemoteData;
}

export function App({ accountSession, initialData }: AppProps = {}) {
  const ledgerWipeDoneRef = useRef<boolean>(readLedgerWipeFlag());

  const [transactions, setTransactions] = useState<Transaction[]>(() => {
    if (initialData) return initialData.transactions;
    // One-time wipe: legacy monthly totals are dropped for the ledger model.
    if (!readLedgerWipeFlag()) return [];
    return loadTransactions();
  });
  const [categories, setCategories] = useState<CategoryDef[]>(() =>
    initialData ? initialData.categories : loadCategories()
  );
  const [investments, setInvestments] = useState<InvestmentHolding[]>(() =>
    initialData ? initialData.investments : loadInvestments()
  );
  const [settings, setSettings] = useState<AppSettings>(() =>
    initialData ? initialData.settings : loadSettings()
  );

  useEffect(() => {
    setNumberFormatLocale(settings.numberFormat ?? 'en-IN');
  }, [settings.numberFormat]);

  const [activePage, setActivePage] = useState<PageId>('home');
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [demoConfirmOpen, setDemoConfirmOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [monthlyDirty, setMonthlyDirty] = useState(false);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => {
    const txs = initialData ? initialData.transactions : loadTransactions();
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
      variant: ToastMessage['variant'] = 'success',
      options?: { actionLabel?: string; onAction?: () => void }
    ) => {
      const id = generateId('toast');
      setToasts((prev) => [
        ...prev,
        {
          id,
          title,
          description,
          variant,
          actionLabel: options?.actionLabel,
          onAction: options?.onAction,
        },
      ]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const syncRemote = useCallback(
    (payload: Record<string, unknown>, errorTitle: string) => {
      if (!accountSession) return;
      void postDataAction(payload).catch((err) => {
        const msg = err instanceof Error ? err.message : 'Sync failed';
        addToast(errorTitle, msg, 'error');
      });
    },
    [accountSession, addToast]
  );

  // Guarded navigation: warn before leaving Add spending with unsaved amounts
  const navigate = useCallback(
    (page: PageId) => {
      if (page !== 'monthly' && activePage === 'monthly' && monthlyDirty) {
        const ok = window.confirm(
          'You have unsaved changes on Add spending. Leave this page and discard them?'
        );
        if (!ok) return;
      }
      setActivePage(page);
    },
    [activePage, monthlyDirty]
  );

  // Warn on tab close / reload while Add spending has unsaved changes
  useEffect(() => {
    if (!monthlyDirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [monthlyDirty]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      const nextSettings: AppSettings = { ...settings, ...patch };
      setSettings(nextSettings);
      saveSettings(nextSettings);
      if (patch.numberFormat !== undefined) {
        setNumberFormatLocale(patch.numberFormat);
      }
      syncRemote(
        {
          action: 'saveSettings',
          lastBackupAt: nextSettings.lastBackupAt ?? null,
          extra: buildExtraPayload(nextSettings, investments, categories),
        },
        'Failed to save settings'
      );
    },
    [settings, investments, categories, syncRemote]
  );

  const handleUpdateFixedBills = useCallback(
    (ids: string[]) => {
      handleUpdateSettings({ fixedBillCategoryIds: ids });
    },
    [handleUpdateSettings]
  );

  // Persist to localStorage
  useEffect(() => {
    saveTransactions(transactions);
  }, [transactions]);

  useEffect(() => {
    saveCategories(categories);
  }, [categories]);

  useEffect(() => {
    saveInvestments(investments);
  }, [investments]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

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
      const isMonthlyTx = (tx: Transaction) => tx.id.startsWith('monthly|');

      const newMonthTxs: Transaction[] = entries.map((entry) => ({
        id: `monthly|${monthKey}|${entry.category}`,
        date: `${monthKey}-01`,
        monthKey,
        amount: entry.amount,
        type: entry.type,
        category: entry.category,
        createdAt: nowIso,
      }));

      setTransactions((prev) => [
        ...prev.filter((tx) => !(tx.monthKey === monthKey && isMonthlyTx(tx))),
        ...newMonthTxs,
      ]);
      setSelectedMonth(monthKey);

      syncRemote(
        { action: 'saveMonth', monthKey, transactions: newMonthTxs },
        'Failed to save month'
      );

      addToast('Month saved', `Saved ${entries.length} entries for ${monthKey}.`);
    },
    [addToast, syncRemote]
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Investments actions
  const handleAddInvestment = useCallback(
    (
      name: string,
      kind: InvestmentKind,
      amount: number,
      date?: string,
      extra?: Partial<Pick<InvestmentHolding, 'nextDueDate' | 'frequency' | 'currentValue'>>
    ) => {
      const newItem: InvestmentHolding = {
        id: generateId(kind),
        name,
        kind,
        amount,
        createdAt: new Date().toISOString(),
        date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined,
        ...extra,
      };
      const next = [...investments, newItem];
      setInvestments(next);
      syncRemote(
        {
          action: 'saveSettings',
          lastBackupAt: settings.lastBackupAt ?? null,
          extra: buildExtraPayload(settings, next, categories),
        },
        'Failed to save investments'
      );
      addToast('Investment added', name);
    },
    [investments, settings, categories, syncRemote, addToast]
  );

  const handleUpdateInvestment = useCallback(
    (
      id: string,
      name: string,
      amount: number,
      extra?: Partial<Pick<InvestmentHolding, 'nextDueDate' | 'frequency' | 'currentValue'>>
    ) => {
      const next = investments.map((item) =>
        item.id === id ? { ...item, name, amount, ...extra } : item
      );
      setInvestments(next);
      syncRemote(
        {
          action: 'saveSettings',
          lastBackupAt: settings.lastBackupAt ?? null,
          extra: buildExtraPayload(settings, next, categories),
        },
        'Failed to save investments'
      );
      addToast('Investment updated', name);
    },
    [investments, settings, categories, syncRemote, addToast]
  );

  const handleDeleteInvestment = useCallback(
    (id: string) => {
      const target = investments.find((i) => i.id === id);
      const next = investments.filter((item) => item.id !== id);
      setInvestments(next);
      syncRemote(
        {
          action: 'saveSettings',
          lastBackupAt: settings.lastBackupAt ?? null,
          extra: buildExtraPayload(settings, next, categories),
        },
        'Failed to save investments'
      );
      addToast('Investment removed', target?.name);
    },
    [investments, settings, categories, syncRemote, addToast]
  );

  const handleAddContribution = useCallback(
    (holdingId: string, amount: number, date: string, note?: string) => {
      const target = investments.find((i) => i.id === holdingId);
      if (!target || !Number.isFinite(amount) || amount <= 0) return;
      const contribution: InvestmentContribution = {
        id: generateId('contrib'),
        date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : new Date().toISOString().slice(0, 10),
        amount,
        ...(note ? { note } : {}),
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
      syncRemote(
        {
          action: 'saveSettings',
          lastBackupAt: settings.lastBackupAt ?? null,
          extra: buildExtraPayload(settings, next, categories),
        },
        'Failed to save investments'
      );
      addToast('Contribution added', `${target.name} +${formatINR(amount, { noDecimals: true })}`);
    },
    [investments, settings, categories, syncRemote, addToast]
  );

  const handleUpdateContribution = useCallback(
    (holdingId: string, contribId: string, amount: number, date: string, note?: string) => {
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
                  ? {
                      ...c,
                      amount,
                      date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : c.date,
                      ...(note !== undefined ? { note } : {}),
                    }
                  : c
              ),
            }
          : item
      );
      setInvestments(next);
      syncRemote(
        {
          action: 'saveSettings',
          lastBackupAt: settings.lastBackupAt ?? null,
          extra: buildExtraPayload(settings, next, categories),
        },
        'Failed to save investments'
      );
      addToast('Contribution updated', target.name);
    },
    [investments, settings, categories, syncRemote, addToast]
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
      syncRemote(
        {
          action: 'saveSettings',
          lastBackupAt: settings.lastBackupAt ?? null,
          extra: buildExtraPayload(settings, next, categories),
        },
        'Failed to save investments'
      );
      addToast('Contribution removed', target.name);
    },
    [investments, settings, categories, syncRemote, addToast]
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
      const updatedMonthTxs = [
        ...transactions.filter(
          (tx) => tx.monthKey === monthKey && tx.id.startsWith('monthly|') && tx.id !== txId
        ),
        nextTx,
      ];
      setTransactions((prev) => [
        ...prev.filter((tx) => tx.id !== txId),
        nextTx,
      ]);
      syncRemote(
        { action: 'saveMonth', monthKey, transactions: updatedMonthTxs },
        'Failed to sync investment to month'
      );
    },
    [categories, transactions, syncRemote]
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
      syncRemote(
        { action: 'saveCategories', categories: nextCats },
        'Failed to save categories'
      );
      addToast('Category added', trimmed);
    },
    [categories, syncRemote, addToast]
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
      const updatedTransactions = transactions
        .filter((tx) => tx.category === oldName)
        .map((tx) => ({
          ...tx,
          category: trimmed,
        }));
      const nextTxs = transactions.map((tx) => {
        if (tx.category !== oldName) return tx;
        return {
          ...tx,
          category: trimmed,
        };
      });

      setCategories(nextCats);
      setTransactions(nextTxs);
      syncRemote(
        {
          action: 'saveCategories',
          categories: nextCats,
          updatedTransactions,
        },
        'Failed to save categories'
      );
      addToast('Category renamed', `${oldName} → ${trimmed}`);
    },
    [categories, transactions, syncRemote, addToast]
  );

  const handleToggleHideCategory = useCallback(
    (categoryId: string) => {
      const target = categories.find((c) => c.id === categoryId);
      if (!target) return;
      const nextCats = categories.map((c) =>
        c.id === categoryId ? { ...c, hidden: !c.hidden } : c
      );
      setCategories(nextCats);
      syncRemote(
        {
          action: 'saveSettings',
          lastBackupAt: settings.lastBackupAt ?? null,
          extra: buildExtraPayload(settings, investments, nextCats),
        },
        'Failed to save category settings'
      );
      addToast(
        target.hidden ? 'Category shown' : 'Category hidden',
        target.name,
        'info'
      );
    },
    [categories, settings, investments, syncRemote, addToast]
  );

  const handleUpdateCategoryColor = useCallback(
    (categoryId: string, color: string) => {
      if (!color) return;
      const nextCats = categories.map((c) =>
        c.id === categoryId ? { ...c, color } : c
      );
      setCategories(nextCats);
      syncRemote(
        { action: 'saveCategories', categories: nextCats },
        'Failed to save categories'
      );
    },
    [categories, syncRemote]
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
      syncRemote(
        {
          action: 'saveSettings',
          lastBackupAt: settings.lastBackupAt ?? null,
          extra: buildExtraPayload(settings, investments, nextCats),
        },
        'Failed to save category settings'
      );
      addToast(
        target.excludeFromSpend
          ? 'Counts as spending'
          : 'Excluded from spending',
        target.name,
        'info'
      );
    },
    [categories, settings, investments, syncRemote, addToast]
  );

  const handleReorderCategory = useCallback(
    (categoryId: string, direction: 'up' | 'down') => {
      const idx = categories.findIndex((c) => c.id === categoryId);
      if (idx === -1) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= categories.length) return;
      const nextCats = [...categories];
      const [moved] = nextCats.splice(idx, 1);
      nextCats.splice(targetIdx, 0, moved);
      setCategories(nextCats);
      syncRemote(
        {
          action: 'saveSettings',
          lastBackupAt: settings.lastBackupAt ?? null,
          extra: buildExtraPayload(settings, investments, nextCats),
        },
        'Failed to save category settings'
      );
    },
    [categories, settings, investments, syncRemote]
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

  const handleExportInvestmentsJSON = useCallback(() => {
    const exportedAt = new Date().toISOString();
    downloadFile(
      JSON.stringify({ version: 1, exportedAt, investments }, null, 2),
      `rupeelog-investments-${exportedAt.slice(0, 10)}.json`,
      'application/json;charset=utf-8;'
    );
    addToast('Investments exported', 'Downloaded investments JSON.');
  }, [investments, addToast]);

  const handleExportInvestmentsCSV = useCallback(() => {
    const escapeCSV = (v: string | number) => {
      const s = String(v);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows: string[] = [
      ['Name', 'Kind', 'Invested Amount', 'Current Value', 'Date', 'Next Due Date', 'Frequency'].join(','),
    ];
    for (const item of investments) {
      rows.push(
        [
          item.name,
          item.kind,
          item.amount.toFixed(2),
          item.currentValue !== undefined ? item.currentValue.toFixed(2) : '',
          item.date ?? '',
          item.nextDueDate ?? '',
          item.frequency ?? '',
        ]
          .map(escapeCSV)
          .join(',')
      );
    }
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadFile(
      rows.join('\n'),
      `rupeelog-investments-${dateStamp}.csv`,
      'text/csv;charset=utf-8;'
    );
    addToast('Investments exported', 'Downloaded investments CSV.');
  }, [investments, addToast]);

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

      syncRemote(
        {
          action: 'replaceAll',
          transactions: nextTxs,
          categories: nextCats,
          lastBackupAt: settings.lastBackupAt ?? null,
          extra: buildExtraPayload(settings, nextInvs, nextCats),
        },
        'Failed to sync data'
      );

      addToast('Data imported', `Loaded ${nextTxs.length} entries.`);
    },
    [categories, investments, settings, syncRemote, addToast]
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

    syncRemote(
      {
        action: 'replaceAll',
        transactions: demoTxs,
        categories,
        lastBackupAt: settings.lastBackupAt ?? null,
        extra: buildExtraPayload(settings, demoInvs, categories),
      },
      'Failed to sync data'
    );

    addToast('Demo data loaded', '3 months of sample entries added.');
  }, [categories, settings, syncRemote, addToast]);

  const handleConfirmReset = useCallback(() => {
    setTransactions([]);
    setCategories(DEFAULT_CATEGORIES);
    setInvestments(DEFAULT_INVESTMENTS);
    setSelectedMonth('ALL');
    setResetConfirmOpen(false);

    clearAllStoredData();

    syncRemote(
      {
        action: 'replaceAll',
        transactions: [],
        categories: DEFAULT_CATEGORIES,
        lastBackupAt: settings.lastBackupAt ?? null,
        extra: buildExtraPayload(settings, DEFAULT_INVESTMENTS, DEFAULT_CATEGORIES),
      },
      'Failed to sync data'
    );

    addToast('Data reset', 'All monthly entries cleared.', 'info');
  }, [settings, syncRemote, addToast]);

  return (
    <div className="min-h-screen bg-transparent text-fg">
      <ResponsiveShell
        activePage={activePage}
        onNavigate={navigate}
        cloudSession={accountSession}
      >
        <div key={activePage} className="page-enter">
          {activePage === 'home' && (
          <HomePage
            transactions={transactions}
            categories={categories}
            investments={investments}
            selectedMonth={selectedMonth}
            availableMonths={availableMonths}
            onChangeMonth={setSelectedMonth}
            onGoToAddSpending={() => navigate('monthly')}
          />
        )}

        {activePage === 'monthly' && (
          <MonthlyEntryPage
            categories={categories}
            transactions={transactions}
            initialMonth={selectedMonth !== 'ALL' ? selectedMonth : undefined}
            fixedBillCategoryIds={settings.fixedBillCategoryIds}
            onSaveMonth={handleSaveMonth}
            onDirtyChange={setMonthlyDirty}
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
            onToggleCategoryExcludeFromSpend={handleToggleCategoryExcludeFromSpend}
            onExportData={handleExportData}
            onExportMonthlyCSV={handleExportMonthlyCSV}
            onImportData={handleImportData}
            onRequestReset={() => setResetConfirmOpen(true)}
            onLoadDemoData={() => setDemoConfirmOpen(true)}
            onNotifyError={(title, desc) => addToast(title, desc, 'error')}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            fixedBillCategoryIds={settings.fixedBillCategoryIds}
            onUpdateFixedBills={handleUpdateFixedBills}
            cloudEmail={accountSession?.email}
            onSignOut={accountSession?.onSignOut}
            onExportInvestmentsJSON={handleExportInvestmentsJSON}
            onExportInvestmentsCSV={handleExportInvestmentsCSV}
            onReorderCategory={handleReorderCategory}
          />
        )}
        </div>
      </ResponsiveShell>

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
