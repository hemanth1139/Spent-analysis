import {
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CASHBACK_CATEGORY,
  getCategoryDirection,
  isIncomeCategory,
} from '../data/defaults';
import type { CategoryDef, Transaction, TransactionType } from '../types';
import {
  formatDateDisplay,
  formatINR,
  generateId,
  getTodayISO,
} from '../utils/format';

interface TransactionsPageProps {
  transactions: Transaction[];
  categories: CategoryDef[];
  onSaveTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (txId: string) => void;
  onToastUndo?: (tx: Transaction) => void;
}

type FormMode = 'DR' | 'CR' | 'CASHBACK';
type FilterKind = 'ALL' | 'DR' | 'CR' | 'CASHBACK';

const CATEGORY_DOT_CLASS: Record<string, string> = {
  'Food & Dining': 'bg-cat-food',
  Groceries: 'bg-cat-groceries',
  'Transportation & Travel': 'bg-cat-transport',
  'Education & College': 'bg-cat-education',
  'Entertainment & Subscriptions': 'bg-cat-entertainment',
  'Mobile & Internet': 'bg-cat-mobile',
  'Pharmacy & Healthcare': 'bg-expense',
  'Online Shopping': 'bg-cashback',
  Investments: 'bg-stocks',
  'Personal Care': 'bg-lic',
  'Family & Friends': 'bg-cat-food',
  'Other Bills': 'bg-fg-subtle',
  'Service & Account Charges': 'bg-fg-muted',
  Insurance: 'bg-lic',
  Miscellaneous: 'bg-fg-subtle',
  'Cashback Earned': 'bg-cashback',
  'Pocket Money': 'bg-income',
  Scholarship: 'bg-mf',
  Freelancing: 'bg-stocks',
  'Gifts Received': 'bg-lic',
  'Other Income': 'bg-income',
  'Income / Credits': 'bg-income',
};

function getCategoryDotClass(categoryName: string): string {
  return CATEGORY_DOT_CLASS[categoryName] ?? 'bg-fg-subtle';
}

const FORM_MODE_META: Record<
  FormMode,
  { label: string; icon: typeof ArrowDownLeft }
> = {
  DR: { label: 'Expense', icon: ArrowUpRight },
  CR: { label: 'Income', icon: ArrowDownLeft },
  CASHBACK: { label: 'Cashback', icon: Sparkles },
};

const FILTER_PILLS: Array<{ id: FilterKind; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'DR', label: 'Expense' },
  { id: 'CR', label: 'Income' },
  { id: 'CASHBACK', label: 'Cashback' },
];

function getYesterdayISO(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDayHeader(
  isoDate: string,
  todayISO: string,
  yesterdayISO: string
): string {
  if (isoDate === todayISO) return 'Today';
  if (isoDate === yesterdayISO) return 'Yesterday';
  return formatDateDisplay(isoDate);
}

export function TransactionsPage({
  transactions,
  categories,
  onSaveTransaction,
  onDeleteTransaction,
  onToastUndo,
}: TransactionsPageProps) {
  const ledgerTxs = useMemo(
    () => transactions.filter((t) => t.entryKind === 'ledger'),
    [transactions]
  );

  // Form state
  const [formMode, setFormMode] = useState<FormMode>('DR');
  const [date, setDate] = useState<string>(getTodayISO());
  const [category, setCategory] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('ALL');
  const [filterKind, setFilterKind] = useState<FilterKind>('ALL');

  // Local undo toast (fallback when onToastUndo is not provided)
  const [undoTx, setUndoTx] = useState<Transaction | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const amountInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  const txType: TransactionType = formMode === 'DR' ? 'DR' : 'CR';

  const typeCategories = useMemo(
    () =>
      categories.filter(
        (c) => !c.hidden && getCategoryDirection(c) === txType
      ),
    [categories, txType]
  );

  // Keep selected category valid when switching formMode
  const effectiveCategory =
    formMode === 'CASHBACK'
      ? CASHBACK_CATEGORY
      : typeCategories.some((c) => c.name === category)
        ? category
        : (typeCategories[0]?.name ?? '');

  // Most-used descriptions for Quick Repeat Chips (top 4)
  const quickDescriptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const tx of ledgerTxs) {
      const desc = tx.description?.trim();
      if (!desc) continue;
      counts.set(desc, (counts.get(desc) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([desc]) => desc);
  }, [ledgerTxs]);

  const resetForm = () => {
    setEditingId(null);
    setFormMode('DR');
    setDate(getTodayISO());
    setCategory('');
    setAmount('');
    setDescription('');
    setIsSheetOpen(false);
  };

  const startEdit = (tx: Transaction, openMobileSheet = false) => {
    setEditingId(tx.id);
    if (tx.type === 'CR' && tx.category === CASHBACK_CATEGORY) {
      setFormMode('CASHBACK');
    } else {
      setFormMode(tx.type);
    }
    setDate(tx.date);
    setCategory(tx.category);
    setAmount(String(tx.amount));
    setDescription(tx.description ?? '');
    if (openMobileSheet) {
      setIsSheetOpen(true);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      amountInputRef.current?.focus();
    }
  };

  const handleDelete = (tx: Transaction) => {
    onDeleteTransaction(tx.id);
    if (editingId === tx.id) {
      resetForm();
    }
    if (onToastUndo) {
      onToastUndo(tx);
      return;
    }
    setUndoTx(tx);
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setUndoTx(null);
      undoTimerRef.current = null;
    }, 4000);
  };

  const handleUndoDelete = () => {
    if (!undoTx) return;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    onSaveTransaction(undoTx);
    setUndoTx(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amt) || amt <= 0) {
      return;
    }
    if (!effectiveCategory) return;

    const tx: Transaction = {
      id: editingId ?? generateId('tx'),
      date,
      monthKey: date.slice(0, 7),
      amount: amt,
      type: txType,
      category: effectiveCategory,
      description: description.trim() || undefined,
      entryKind: 'ledger',
      createdAt: editingId
        ? (ledgerTxs.find((t) => t.id === editingId)?.createdAt ??
          new Date().toISOString())
        : new Date().toISOString(),
    };
    onSaveTransaction(tx);
    resetForm();
  };

  const handleFirstTransactionCTA = () => {
    if (window.innerWidth < 1024) {
      setIsSheetOpen(true);
    } else {
      amountInputRef.current?.focus();
    }
  };

  const usedCategories = useMemo(() => {
    const set = new Set<string>();
    for (const tx of ledgerTxs) {
      set.add(tx.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [ledgerTxs]);

  const filteredTxs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ledgerTxs.filter((tx) => {
      if (filterKind === 'DR' && tx.type !== 'DR') return false;
      if (
        filterKind === 'CR' &&
        (tx.type !== 'CR' || tx.category === CASHBACK_CATEGORY)
      ) {
        return false;
      }
      if (
        filterKind === 'CASHBACK' &&
        !(tx.type === 'CR' && tx.category === CASHBACK_CATEGORY)
      ) {
        return false;
      }
      if (filterCategory !== 'ALL' && tx.category !== filterCategory) {
        return false;
      }
      if (q) {
        const haystack = `${tx.description ?? ''} ${tx.category}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [ledgerTxs, searchQuery, filterCategory, filterKind]);

  const hasActiveFilter =
    searchQuery.trim() !== '' ||
    filterCategory !== 'ALL' ||
    filterKind !== 'ALL';

  const clearFilters = () => {
    setSearchQuery('');
    setFilterCategory('ALL');
    setFilterKind('ALL');
  };

  const todayISO = getTodayISO();
  const yesterdayISO = getYesterdayISO();

  const dateGroups = useMemo(() => {
    const sorted = [...filteredTxs].sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.createdAt.localeCompare(a.createdAt);
    });
    const map = new Map<string, { txs: Transaction[]; net: number }>();
    for (const tx of sorted) {
      const group = map.get(tx.date) ?? { txs: [], net: 0 };
      group.txs.push(tx);
      group.net += tx.type === 'CR' ? tx.amount : -tx.amount;
      map.set(tx.date, group);
    }
    return Array.from(map.entries());
  }, [filteredTxs]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let cashback = 0;
    for (const tx of ledgerTxs) {
      if (tx.type === 'CR') {
        income += tx.amount;
        const cat = categories.find((c) => c.name === tx.category);
        if (cat && isIncomeCategory(cat) && tx.category === CASHBACK_CATEGORY) {
          cashback += tx.amount;
        }
      } else {
        expense += tx.amount;
      }
    }
    return { income, expense, cashback, balance: income - expense };
  }, [ledgerTxs, categories]);

  const renderFormContent = (isMobileSheet: boolean) => (
    <>
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-fg">
          {editingId ? 'Edit transaction' : 'Add transaction'}
        </h2>
        <div className="flex items-center gap-1.5">
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-border px-2.5 text-[11px] font-semibold text-fg-muted transition-colors hover:border-border-hover hover:text-fg"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}
          {isMobileSheet && !editingId && (
            <button
              type="button"
              onClick={() => setIsSheetOpen(false)}
              aria-label="Close form"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-fg-muted transition-colors hover:border-border-hover hover:text-fg"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        {/* 3-option Type toggle: Expense | Income | Cashback */}
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-border bg-bg p-1">
          {(['DR', 'CR', 'CASHBACK'] as FormMode[]).map((mode) => {
            const meta = FORM_MODE_META[mode];
            const Icon = meta.icon;
            const active = formMode === mode;
            const activeClass =
              mode === 'CR'
                ? 'border-income/30 bg-income/12 text-income'
                : mode === 'CASHBACK'
                  ? 'border-cashback/30 bg-cashback/12 text-cashback'
                  : 'border-expense/30 bg-expense/12 text-expense';
            return (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setFormMode(mode);
                  if (mode === 'CASHBACK') {
                    setCategory(CASHBACK_CATEGORY);
                  } else {
                    setCategory('');
                  }
                }}
                className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition-all duration-150 ${
                  active
                    ? activeClass
                    : 'border-transparent text-fg-muted hover:text-fg'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                {meta.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-fg-muted">
              Date
            </label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="input-base tabular-nums min-h-[44px] w-full px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-fg-muted">
              Amount (₹)
            </label>
            <input
              ref={!isMobileSheet ? amountInputRef : undefined}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              required
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="input-base tabular-nums min-h-[44px] w-full px-3 py-2 text-right text-sm font-semibold"
            />
          </div>
        </div>

        {formMode === 'CASHBACK' ? (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-fg-muted">
              Category
            </label>
            <div className="flex min-h-[44px] items-center gap-2 rounded-lg border border-border bg-bg px-3.5 py-2 text-sm text-fg">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-cashback" />
              <span className="font-medium">{CASHBACK_CATEGORY}</span>
            </div>
          </div>
        ) : (
          <div>
            <label className="mb-1.5 block text-xs font-medium text-fg-muted">
              Category
            </label>
            <select
              required
              value={effectiveCategory}
              onChange={(e) => setCategory(e.target.value)}
              className="input-base min-h-[44px] w-full px-3.5 py-2 text-sm"
            >
              {typeCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-fg-muted">
            Description{' '}
            <span className="font-normal text-fg-subtle">
              (optional)
            </span>
          </label>
          <input
            type="text"
            maxLength={120}
            placeholder="e.g. Swiggy order, salary credit, Amazon"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="input-base min-h-[44px] w-full px-3.5 py-2 text-sm"
          />

          {quickDescriptions.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {quickDescriptions.map((desc) => (
                <button
                  key={desc}
                  type="button"
                  onClick={() => setDescription(desc)}
                  className="inline-flex min-h-[28px] max-w-[160px] items-center truncate rounded-full border border-border bg-bg px-2.5 py-0.5 text-[11px] font-medium text-fg-muted transition-colors hover:border-border-hover hover:bg-surface-hover hover:text-fg"
                >
                  {desc}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="submit"
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg transition-all duration-150 hover:bg-accent-hover active:scale-[0.98]"
          >
            {editingId ? (
              <Pencil className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {editingId ? 'Update transaction' : 'Add transaction'}
          </button>

          {isMobileSheet && editingId && (
            <button
              type="button"
              onClick={() => {
                const target = ledgerTxs.find((t) => t.id === editingId);
                if (target) handleDelete(target);
              }}
              aria-label="Delete transaction"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-expense/30 bg-expense/12 px-4 py-2.5 text-sm font-semibold text-expense transition-colors hover:bg-expense/20"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </button>
          )}
        </div>
      </form>
    </>
  );

  return (
    <div className="animate-view-enter mx-auto w-full max-w-5xl space-y-4 px-4 sm:space-y-6 sm:px-6">
      {/* Summary strip */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card-surface rounded-xl p-4">
          <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">
            Income
          </p>
          <p className="privacy-amount tabular-nums mt-1.5 text-lg font-bold text-income sm:text-2xl">
            {formatINR(totals.income, { noDecimals: true })}
          </p>
        </div>
        <div className="card-surface rounded-xl p-4">
          <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">
            Expenses
          </p>
          <p className="privacy-amount tabular-nums mt-1.5 text-lg font-bold text-expense sm:text-2xl">
            {formatINR(totals.expense, { noDecimals: true })}
          </p>
        </div>
        <div className="card-surface rounded-xl p-4">
          <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">
            Cashback
          </p>
          <p className="privacy-amount tabular-nums mt-1.5 text-lg font-bold text-cashback sm:text-2xl">
            {formatINR(totals.cashback, { noDecimals: true })}
          </p>
        </div>
        <div className="card-surface rounded-xl p-4">
          <p className="text-xs font-medium tracking-wide text-fg-muted uppercase">
            Balance
          </p>
          <p
            className={`privacy-amount tabular-nums mt-1.5 text-lg font-bold sm:text-2xl ${
              totals.balance > 0
                ? 'text-income'
                : totals.balance < 0
                  ? 'text-expense'
                  : 'text-fg'
            }`}
          >
            {formatINR(Math.abs(totals.balance), { noDecimals: true })}
            {totals.balance < 0 && ' over'}
          </p>
        </div>
      </section>

      {/* Main 2-column split on laptop (lg+); list-first on mobile */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Sticky Left Sidebar Form (Laptop only) */}
        <aside className="hidden lg:block lg:w-[360px] lg:shrink-0 lg:sticky lg:top-20">
          <section className="card-surface rounded-xl p-5">
            {renderFormContent(false)}
          </section>
        </aside>

        {/* Right Column: Search, Filter & Date-Grouped Feed */}
        <section className="card-surface min-w-0 flex-1 rounded-xl p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-fg">
              Entries
              <span className="tabular-nums ml-2 text-[11px] font-medium text-fg-muted">
                {hasActiveFilter
                  ? `${filteredTxs.length} of ${ledgerTxs.length}`
                  : `${ledgerTxs.length} transaction${ledgerTxs.length === 1 ? '' : 's'}`}
              </span>
            </h2>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-[11px] font-semibold text-fg-muted transition-colors hover:text-fg"
              >
                Clear filters
              </button>
            )}
          </div>

          {/* Smart Search & Filter Strip */}
          {ledgerTxs.length > 0 && (
            <div className="mb-4 space-y-2.5">
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Swiggy, Amazon, etc."
                    aria-label="Search transactions"
                    className="input-base min-h-[40px] w-full py-1.5 pr-3 pl-9 text-xs sm:text-sm"
                  />
                </div>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  aria-label="Filter by category"
                  className="input-base min-h-[40px] px-3 py-1.5 text-xs sm:w-44 sm:text-sm"
                >
                  <option value="ALL">All categories</option>
                  {usedCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {FILTER_PILLS.map((pill) => {
                  const active = filterKind === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => setFilterKind(pill.id)}
                      className={`min-h-[32px] rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-accent text-accent-fg'
                          : 'border border-border bg-bg text-fg-muted hover:bg-surface-hover hover:text-fg'
                      }`}
                    >
                      {pill.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Empty States or Date-Grouped Feed */}
          {ledgerTxs.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-bg/50 px-6 py-12 text-center">
              <p className="text-sm font-semibold text-fg">
                No transactions yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-fg-muted">
                Track daily expenses, income, and cashback entries in one place.
              </p>
              <button
                type="button"
                onClick={handleFirstTransactionCTA}
                className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-fg transition-all duration-150 hover:bg-accent-hover active:scale-[0.98]"
              >
                <Plus className="h-4 w-4" />
                Log your first transaction
              </button>
            </div>
          ) : dateGroups.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-xs font-medium text-fg-muted">
                No transactions match your search or filters.
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-2 text-xs font-semibold text-fg underline underline-offset-2 hover:text-fg-muted"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {dateGroups.map(([isoDate, group]) => (
                <div key={isoDate}>
                  <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border/70 bg-surface/95 py-2 backdrop-blur-xs">
                    <p className="tabular-nums text-[11px] font-semibold tracking-wide text-fg-muted uppercase">
                      {formatDayHeader(isoDate, todayISO, yesterdayISO)}
                    </p>
                    <p
                      className={`privacy-amount tabular-nums text-[11px] font-semibold ${
                        group.net > 0
                          ? 'text-income'
                          : group.net < 0
                            ? 'text-fg-muted'
                            : 'text-fg-subtle'
                      }`}
                    >
                      {group.net > 0 ? '+' : group.net < 0 ? '−' : ''}
                      {formatINR(Math.abs(group.net), { noDecimals: true })}
                    </p>
                  </div>

                  <div className="divide-y divide-border">
                    {group.txs.map((tx) => {
                      const isIncome = tx.type === 'CR';
                      const isCashback =
                        isIncome && tx.category === CASHBACK_CATEGORY;
                      return (
                        <div
                          key={tx.id}
                          onClick={() => {
                            if (window.innerWidth < 640) {
                              startEdit(tx, true);
                            }
                          }}
                          className="group flex min-h-[48px] cursor-pointer items-center gap-2.5 rounded-lg px-1.5 py-2.5 transition-colors hover:bg-surface-hover/60 sm:cursor-default"
                        >
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${getCategoryDotClass(tx.category)}`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold text-fg sm:text-sm">
                              {tx.description || tx.category}
                            </p>
                            <p className="tabular-nums truncate text-[11px] text-fg-muted">
                              {tx.description ? tx.category : formatDateDisplay(tx.date)}
                            </p>
                          </div>
                          <span
                            className={`privacy-amount tabular-nums shrink-0 text-xs font-bold sm:text-sm ${
                              isCashback
                                ? 'text-cashback'
                                : isIncome
                                  ? 'text-income'
                                  : 'text-fg'
                            }`}
                          >
                            {isIncome ? '+' : '−'}
                            {formatINR(tx.amount, { noDecimals: true })}
                          </span>
                          <div className="hidden shrink-0 items-center gap-1 sm:flex sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                startEdit(tx, false);
                              }}
                              aria-label="Edit transaction"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDelete(tx);
                              }}
                              aria-label="Delete transaction"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-expense/12 hover:text-expense"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Mobile Floating + Add Button */}
      <button
        type="button"
        onClick={() => {
          resetForm();
          setIsSheetOpen(true);
        }}
        className="fixed right-4 bottom-20 z-30 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-fg shadow-lg transition-transform hover:bg-accent-hover active:scale-95 lg:hidden"
      >
        <Plus className="h-4 w-4" />
        Add
      </button>

      {/* Mobile Bottom Sheet for Add / Edit */}
      {isSheetOpen && (
        <div
          className="fixed inset-0 z-40 bg-bg/75 backdrop-blur-xs lg:hidden"
          onClick={() => setIsSheetOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingId ? 'Edit transaction' : 'Add transaction'}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet fixed inset-x-0 bottom-0 z-50 max-h-[90dvh] overflow-y-auto rounded-t-2xl border-t border-border bg-surface p-4 pb-6 shadow-2xl"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border" />
            {renderFormContent(true)}
          </div>
        </div>
      )}

      {/* Local 4s Undo Delete Toast (when onToastUndo is not provided) */}
      {undoTx && (
        <div className="animate-toast fixed bottom-20 left-1/2 z-40 flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 items-center justify-between gap-3 rounded-xl border border-border bg-surface-elevated px-4 py-3 shadow-xl lg:bottom-6">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-fg">
              Deleted {undoTx.description || undoTx.category}
            </p>
            <p className="privacy-amount tabular-nums text-[11px] text-fg-muted">
              {formatINR(undoTx.amount, { noDecimals: true })}
            </p>
          </div>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-fg transition-colors hover:bg-accent-hover"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Undo
          </button>
        </div>
      )}
    </div>
  );
}
