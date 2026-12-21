import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Lock,
  Plus,
  Search,
  SlidersHorizontal,
  StickyNote,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TransactionDetailPanel } from '../components/TransactionDetailPanel';
import { UNCATEGORIZED_CATEGORY } from '../data/defaults';
import type {
  CategoryDef,
  Transaction,
  TransactionFilters,
  TransactionSource,
  TransactionType,
} from '../types';
import { formatDateDisplay, formatINR, formatMonthLabel } from '../utils/format';
import type { ManualMatchCandidate } from '../utils/manualMatcher';

export interface TransactionsPageProps {
  transactions: Transaction[];
  categories: CategoryDef[];
  filters: TransactionFilters;
  manualMatches: ManualMatchCandidate[];
  onChangeFilters: (next: TransactionFilters) => void;
  onUpdateCategory: (txId: string, newCategory: string) => void;
  onApplyAndSaveRule: (txId: string, keyword: string, category: string) => void;
  onUpdateNotes: (txId: string, notes: string) => void;
  onToggleLock: (txId: string) => void;
  onEditManualTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (tx: Transaction) => void;
  onDismissMatch: (pairKey: string) => void;
  onOpenUpload: () => void;
  onOpenAdd: () => void;
}

type SortField = 'date' | 'merchant' | 'category' | 'amount';
type SortDir = 'asc' | 'desc';

export function TransactionsPage({
  transactions,
  categories,
  filters,
  manualMatches,
  onChangeFilters,
  onUpdateCategory,
  onApplyAndSaveRule,
  onUpdateNotes,
  onToggleLock,
  onEditManualTransaction,
  onDeleteTransaction,
  onDismissMatch,
  onOpenUpload,
  onOpenAdd,
}: TransactionsPageProps) {
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const filterContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!filtersOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFiltersOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (
        filterContainerRef.current &&
        !filterContainerRef.current.contains(e.target as Node) &&
        window.innerWidth >= 768
      ) {
        setFiltersOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [filtersOpen]);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.name, c.color));
    return map;
  }, [categories]);

  const matchByTxId = useMemo(() => {
    const map = new Map<string, ManualMatchCandidate>();
    for (const candidate of manualMatches) {
      if (!map.has(candidate.manualTx.id)) {
        map.set(candidate.manualTx.id, candidate);
      }
      if (!map.has(candidate.importedTx.id)) {
        map.set(candidate.importedTx.id, candidate);
      }
    }
    return map;
  }, [manualMatches]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((tx) => {
      if (tx.monthKey) set.add(tx.monthKey);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const uncategorizedCount = useMemo(
    () => transactions.filter((tx) => tx.category === UNCATEGORIZED_CATEGORY).length,
    [transactions]
  );

  const updateFilters = (next: TransactionFilters) => {
    setPage(1);
    onChangeFilters(next);
  };

  const clearAllFilters = () => {
    updateFilters({
      search: '',
      month: 'ALL',
      category: 'ALL',
      type: 'ALL',
      source: 'ALL',
      uncategorizedOnly: false,
    });
  };

  const activeFilterCount =
    (filters.month !== 'ALL' ? 1 : 0) +
    (filters.uncategorizedOnly || filters.category !== 'ALL' ? 1 : 0) +
    (filters.type !== 'ALL' ? 1 : 0) +
    (filters.source !== 'ALL' ? 1 : 0);

  const hasSearch = filters.search.trim().length > 0;
  const showSummaryRow = activeFilterCount > 0 || hasSearch;

  const filtered = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (filters.month !== 'ALL' && tx.monthKey !== filters.month) return false;
      if (filters.uncategorizedOnly && tx.category !== UNCATEGORIZED_CATEGORY) {
        return false;
      }
      if (
        !filters.uncategorizedOnly &&
        filters.category !== 'ALL' &&
        tx.category !== filters.category
      ) {
        return false;
      }
      if (filters.type !== 'ALL' && tx.type !== filters.type) return false;
      if (filters.source !== 'ALL' && tx.source !== filters.source) return false;
      if (q) {
        const haystack = [
          tx.merchant,
          tx.description,
          tx.category,
          tx.refNo,
          tx.notes ?? '',
          tx.paymentMode ?? '',
          tx.amount.toFixed(2),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, filters]);

  const sorted = useMemo(() => {
    const copy = [...filtered];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'date':
          cmp = a.date.localeCompare(b.date);
          if (cmp === 0) cmp = (a.slNo ?? 0) - (b.slNo ?? 0);
          break;
        case 'merchant':
          cmp = (a.merchant || a.description).localeCompare(
            b.merchant || b.description
          );
          break;
        case 'category':
          cmp = a.category.localeCompare(b.category);
          break;
        case 'amount':
          cmp = a.amount - b.amount;
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [filtered, sortField, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginated = sorted.slice(startIndex, startIndex + pageSize);

  const summary = useMemo(() => {
    let spent = 0;
    let received = 0;
    for (const tx of filtered) {
      if (tx.type === 'DR') spent += tx.amount;
      else received += tx.amount;
    }
    return { spent, received };
  }, [filtered]);

  const selectedTx = useMemo(
    () =>
      selectedTxId
        ? transactions.find((tx) => tx.id === selectedTxId) ?? null
        : null,
    [selectedTxId, transactions]
  );

  const selectedMatch = selectedTx ? matchByTxId.get(selectedTx.id) ?? null : null;

  const handleSort = (field: SortField) => {
    setPage(1);
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir(field === 'date' || field === 'amount' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="h-3 w-3 opacity-40" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-[#2563EB] dark:text-blue-400" />
    ) : (
      <ArrowDown className="h-3 w-3 text-[#2563EB] dark:text-blue-400" />
    );
  };

  const filterFormContent = (
    <div className="space-y-4">
      <div>
        <label
          htmlFor="tx-filter-month"
          className="mb-1.5 block text-[11px] font-semibold text-[#64748B] uppercase tracking-wider dark:text-slate-400"
        >
          Month
        </label>
        <select
          id="tx-filter-month"
          value={filters.month}
          onChange={(e) => updateFilters({ ...filters, month: e.target.value })}
          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100"
        >
          <option value="ALL">All Months</option>
          {availableMonths.map((m) => (
            <option key={m} value={m}>
              {formatMonthLabel(m)}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label
            htmlFor="tx-filter-category"
            className="text-[11px] font-semibold text-[#64748B] uppercase tracking-wider dark:text-slate-400"
          >
            Category
          </label>
          <button
            type="button"
            onClick={() =>
              updateFilters({
                ...filters,
                uncategorizedOnly: !filters.uncategorizedOnly,
                category: !filters.uncategorizedOnly ? 'ALL' : filters.category,
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition ${
              filters.uncategorizedOnly
                ? 'bg-[#FEF3C7] text-[#B45309] ring-1 ring-amber-400 dark:bg-amber-900/50 dark:text-amber-200 dark:ring-amber-600'
                : 'bg-[#F8FAFC] text-[#64748B] ring-1 ring-[#E2E8F0] hover:bg-slate-100 dark:bg-[#0F172A] dark:text-slate-300 dark:ring-slate-700'
            }`}
          >
            {UNCATEGORIZED_CATEGORY}
            <span className="tabular-nums font-bold">{uncategorizedCount}</span>
          </button>
        </div>
        <select
          id="tx-filter-category"
          value={filters.uncategorizedOnly ? UNCATEGORIZED_CATEGORY : filters.category}
          onChange={(e) =>
            updateFilters({
              ...filters,
              category: e.target.value,
              uncategorizedOnly: false,
            })
          }
          className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100"
        >
          <option value="ALL">All Categories</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.name}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <span className="mb-1.5 block text-[11px] font-semibold text-[#64748B] uppercase tracking-wider dark:text-slate-400">
          Type
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { value: 'ALL', label: 'All' },
              { value: 'DR', label: 'Debits' },
              { value: 'CR', label: 'Credits' },
            ] as Array<{ value: 'ALL' | TransactionType; label: string }>
          ).map((opt) => {
            const active = filters.type === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateFilters({ ...filters, type: opt.value })}
                className={`rounded-xl border py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-[#2563EB] bg-blue-50 text-[#2563EB] dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <span className="mb-1.5 block text-[11px] font-semibold text-[#64748B] uppercase tracking-wider dark:text-slate-400">
          Source
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { value: 'ALL', label: 'All' },
              { value: 'kotak_csv', label: 'Kotak CSV' },
              { value: 'manual', label: 'Manual' },
            ] as Array<{ value: 'ALL' | TransactionSource; label: string }>
          ).map((opt) => {
            const active = filters.source === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateFilters({ ...filters, source: opt.value })}
                className={`rounded-xl border py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-[#2563EB] bg-blue-50 text-[#2563EB] dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 dark:border-slate-700">
        <button
          type="button"
          onClick={clearAllFilters}
          disabled={!showSummaryRow}
          className="text-xs font-semibold text-[#B91C1C] transition hover:underline disabled:cursor-not-allowed disabled:opacity-40 dark:text-red-400"
        >
          Clear all filters
        </button>
        <button
          type="button"
          onClick={() => setFiltersOpen(false)}
          className="rounded-xl bg-[#2563EB] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
        >
          Done
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-3 sm:space-y-4">
      {/* Top Search + Single Filters Button */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#64748B] dark:text-slate-400" />
            <input
              type="text"
              placeholder="Search merchant, description, ref, notes..."
              value={filters.search}
              onChange={(e) => updateFilters({ ...filters, search: e.target.value })}
              className="w-full rounded-xl border border-[#E2E8F0] bg-white py-2.5 pr-9 pl-10 text-base text-[#0F172A] shadow-2xs outline-none transition placeholder:text-[#64748B] focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 sm:text-xs dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-100 dark:placeholder:text-slate-400"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => updateFilters({ ...filters, search: '' })}
                className="absolute top-1/2 right-3 -translate-y-1/2 text-[#64748B] transition hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div ref={filterContainerRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setFiltersOpen((prev) => !prev)}
              aria-expanded={filtersOpen}
              aria-haspopup="dialog"
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold shadow-2xs transition ${
                activeFilterCount > 0 || filtersOpen
                  ? 'border-[#2563EB]/50 bg-blue-50 text-[#2563EB] dark:border-blue-600 dark:bg-blue-950/60 dark:text-blue-300'
                  : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-[#F8FAFC] dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="tabular-nums inline-flex h-4.5 min-w-[18px] items-center justify-center rounded-full bg-[#2563EB] px-1 text-[10px] font-bold text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {/* Desktop Popover */}
            {filtersOpen && (
              <div
                role="dialog"
                aria-label="Filter transactions"
                className="animate-modal absolute top-full right-0 z-30 mt-2 hidden w-80 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xl md:block dark:border-slate-700 dark:bg-[#1E293B]"
              >
                {filterFormContent}
              </div>
            )}
          </div>
        </div>

        {/* Active Filters Live Summary Row */}
        {showSummaryRow && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white/80 px-3 py-2 text-[11px] dark:border-slate-700/80 dark:bg-[#1E293B]/80">
            <div className="flex flex-wrap items-center gap-1.5">
              {hasSearch && (
                <button
                  type="button"
                  onClick={() => updateFilters({ ...filters, search: '' })}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2.5 py-0.5 font-medium text-[#0F172A] ring-1 ring-[#E2E8F0] hover:bg-slate-100 dark:bg-[#0F172A] dark:text-slate-200 dark:ring-slate-700"
                >
                  &ldquo;{filters.search.trim()}&rdquo;
                  <X className="h-3 w-3 text-[#64748B]" />
                </button>
              )}
              {filters.month !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => updateFilters({ ...filters, month: 'ALL' })}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2.5 py-0.5 font-medium text-[#0F172A] ring-1 ring-[#E2E8F0] hover:bg-slate-100 dark:bg-[#0F172A] dark:text-slate-200 dark:ring-slate-700"
                >
                  {formatMonthLabel(filters.month)}
                  <X className="h-3 w-3 text-[#64748B]" />
                </button>
              )}
              {filters.uncategorizedOnly && (
                <button
                  type="button"
                  onClick={() =>
                    updateFilters({ ...filters, uncategorizedOnly: false })
                  }
                  className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 font-semibold text-[#B45309] dark:bg-amber-900/40 dark:text-amber-300"
                >
                  {UNCATEGORIZED_CATEGORY}
                  <X className="h-3 w-3" />
                </button>
              )}
              {!filters.uncategorizedOnly && filters.category !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => updateFilters({ ...filters, category: 'ALL' })}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2.5 py-0.5 font-medium text-[#0F172A] ring-1 ring-[#E2E8F0] hover:bg-slate-100 dark:bg-[#0F172A] dark:text-slate-200 dark:ring-slate-700"
                >
                  {filters.category}
                  <X className="h-3 w-3 text-[#64748B]" />
                </button>
              )}
              {filters.type !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => updateFilters({ ...filters, type: 'ALL' })}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2.5 py-0.5 font-medium text-[#0F172A] ring-1 ring-[#E2E8F0] hover:bg-slate-100 dark:bg-[#0F172A] dark:text-slate-200 dark:ring-slate-700"
                >
                  {filters.type === 'DR' ? 'Debits' : 'Credits'}
                  <X className="h-3 w-3 text-[#64748B]" />
                </button>
              )}
              {filters.source !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => updateFilters({ ...filters, source: 'ALL' })}
                  className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2.5 py-0.5 font-medium text-[#0F172A] ring-1 ring-[#E2E8F0] hover:bg-slate-100 dark:bg-[#0F172A] dark:text-slate-200 dark:ring-slate-700"
                >
                  {filters.source === 'manual' ? 'Manual' : 'Kotak CSV'}
                  <X className="h-3 w-3 text-[#64748B]" />
                </button>
              )}
              <button
                type="button"
                onClick={clearAllFilters}
                className="px-1.5 py-0.5 font-semibold text-[#2563EB] hover:underline dark:text-blue-400"
              >
                Clear
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-[#64748B] dark:text-slate-400">
                <strong className="tabular-nums text-[#0F172A] dark:text-slate-100">
                  {filtered.length}
                </strong>{' '}
                {filtered.length === 1 ? 'entry' : 'entries'}
              </span>
              <span className="tabular-nums font-semibold text-[#B91C1C] dark:text-red-400">
                Spent {formatINR(summary.spent)}
              </span>
              <span className="tabular-nums font-semibold text-[#047857] dark:text-emerald-400">
                Received {formatINR(summary.received)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Empty State (no transactions at all) */}
      {transactions.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-[#1E293B]">
          <p className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
            No transactions yet
          </p>
          <p className="mx-auto mt-1 max-w-xs text-xs text-[#64748B] dark:text-slate-400">
            Upload a bank statement CSV or add a manual cash entry to start tracking.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onOpenUpload}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
            >
              <Upload className="h-3.5 w-3.5" />
              Upload CSV
            </button>
            <button
              type="button"
              onClick={onOpenAdd}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Entry
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* MOBILE (< 768px): Compact Clean Cards */}
          <div className="space-y-2 md:hidden">
            {paginated.length === 0 ? (
              <div className="rounded-2xl border border-[#E2E8F0] bg-white px-4 py-10 text-center dark:border-slate-700 dark:bg-[#1E293B]">
                <p className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
                  No matching transactions
                </p>
                <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                  Try adjusting your search or filters.
                </p>
              </div>
            ) : (
              paginated.map((tx) => {
                const isUncat = tx.category === UNCATEGORIZED_CATEGORY;
                const isLocked = Boolean(tx.manualCategory);
                const hasMatch = matchByTxId.has(tx.id);
                const dotColor = categoryColorMap.get(tx.category) ?? '#94A3B8';

                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setSelectedTxId(tx.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-2xl border bg-white p-3.5 text-left transition active:scale-[0.99] dark:bg-[#1E293B] ${
                      selectedTxId === tx.id
                        ? 'border-[#2563EB] ring-1 ring-[#2563EB]/30'
                        : 'border-[#E2E8F0] dark:border-slate-700/80'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold text-[#0F172A] dark:text-slate-100">
                          {tx.merchant || tx.description}
                        </span>
                        {isLocked && (
                          <Lock
                            className="h-3 w-3 shrink-0 text-[#2563EB] dark:text-blue-400"
                            aria-label="Locked"
                          />
                        )}
                        {hasMatch && (
                          <AlertTriangle
                            className="h-3 w-3 shrink-0 text-[#B45309] dark:text-amber-300"
                            aria-label="Possible duplicate"
                          />
                        )}
                        {tx.notes && (
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500"
                            aria-label="Has note"
                          />
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                          {formatDateDisplay(tx.date)}
                        </span>
                        {isUncat ? (
                          <span className="inline-flex rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#B45309] dark:bg-amber-900/40 dark:text-amber-300">
                            {UNCATEGORIZED_CATEGORY}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#0F172A] ring-1 ring-[#E2E8F0] dark:bg-[#0F172A] dark:text-slate-300 dark:ring-slate-700">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: dotColor }}
                            />
                            {tx.category}
                          </span>
                        )}
                        {tx.source === 'manual' && (
                          <span className="inline-flex rounded-full bg-[#E0F2FE] px-1.5 py-0.5 text-[9px] font-semibold text-[#0369A1] dark:bg-sky-900/40 dark:text-sky-300">
                            Manual
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span
                        className={`tabular-nums text-[13px] font-semibold ${
                          tx.type === 'CR'
                            ? 'text-[#047857] dark:text-emerald-400'
                            : 'text-[#B91C1C] dark:text-red-400'
                        }`}
                      >
                        {tx.type === 'CR' ? '+' : '-'}
                        {formatINR(tx.amount)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* DESKTOP / TABLET (>= 768px): Crisp 4-Column Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white md:block dark:border-slate-700 dark:bg-[#1E293B]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[10px] font-semibold tracking-wider text-[#64748B] uppercase dark:border-slate-700 dark:bg-[#0F172A]/70 dark:text-slate-400">
                    <th className="w-36 px-5 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('date')}
                        className="inline-flex items-center gap-1 transition hover:text-[#0F172A] dark:hover:text-slate-100"
                      >
                        Date {renderSortIcon('date')}
                      </button>
                    </th>
                    <th className="px-5 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('merchant')}
                        className="inline-flex items-center gap-1 transition hover:text-[#0F172A] dark:hover:text-slate-100"
                      >
                        Merchant {renderSortIcon('merchant')}
                      </button>
                    </th>
                    <th className="w-56 px-5 py-3">
                      <button
                        type="button"
                        onClick={() => handleSort('category')}
                        className="inline-flex items-center gap-1 transition hover:text-[#0F172A] dark:hover:text-slate-100"
                      >
                        Category {renderSortIcon('category')}
                      </button>
                    </th>
                    <th className="w-40 px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSort('amount')}
                        className="inline-flex items-center justify-end gap-1 transition hover:text-[#0F172A] dark:hover:text-slate-100"
                      >
                        Amount {renderSortIcon('amount')}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-700/70">
                  {paginated.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-12 text-center">
                        <p className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
                          No matching transactions
                        </p>
                        <p className="mt-1 text-xs text-[#64748B] dark:text-slate-400">
                          Try adjusting your search or clearing active filters.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    paginated.map((tx) => {
                      const isUncat = tx.category === UNCATEGORIZED_CATEGORY;
                      const isLocked = Boolean(tx.manualCategory);
                      const hasMatch = matchByTxId.has(tx.id);
                      const dotColor = categoryColorMap.get(tx.category) ?? '#94A3B8';
                      const isSelected = selectedTxId === tx.id;

                      return (
                        <tr
                          key={tx.id}
                          tabIndex={0}
                          onClick={() => setSelectedTxId(tx.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setSelectedTxId(tx.id);
                            }
                          }}
                          className={`cursor-pointer transition outline-none focus-visible:bg-blue-50/70 dark:focus-visible:bg-blue-950/40 ${
                            isSelected
                              ? 'bg-blue-50/80 dark:bg-blue-950/35'
                              : 'hover:bg-[#F8FAFC] dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <td className="whitespace-nowrap px-5 py-3.5 text-[#64748B] dark:text-slate-400">
                            {formatDateDisplay(tx.date)}
                          </td>

                          <td className="max-w-md px-5 py-3.5">
                            <div className="flex items-center gap-2">
                              <span
                                className="truncate font-semibold text-[#0F172A] dark:text-slate-100"
                                title={tx.description}
                              >
                                {tx.merchant || tx.description}
                              </span>
                              <div className="flex shrink-0 items-center gap-1.5">
                                {tx.source === 'manual' && (
                                  <span className="inline-flex rounded-full bg-[#E0F2FE] px-1.5 py-0.5 text-[9px] font-semibold text-[#0369A1] dark:bg-sky-900/40 dark:text-sky-300">
                                    Manual
                                  </span>
                                )}
                                {isLocked && (
                                  <Lock
                                    className="h-3 w-3 text-[#2563EB] dark:text-blue-400"
                                    aria-label="Category locked"
                                  />
                                )}
                                {hasMatch && (
                                  <AlertTriangle
                                    className="h-3 w-3 text-[#B45309] dark:text-amber-300"
                                    aria-label="Possible duplicate match"
                                  />
                                )}
                                {tx.notes && (
                                  <StickyNote
                                    className="h-3 w-3 text-[#64748B] dark:text-slate-400"
                                    aria-label="Has note"
                                  />
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-5 py-3.5">
                            {isUncat ? (
                              <span className="inline-flex rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309] dark:bg-amber-900/40 dark:text-amber-300">
                                {UNCATEGORIZED_CATEGORY}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-2 text-[#0F172A] dark:text-slate-200">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: dotColor }}
                                />
                                <span className="truncate font-medium">
                                  {tx.category}
                                </span>
                              </span>
                            )}
                          </td>

                          <td className="whitespace-nowrap px-5 py-3.5 text-right">
                            <span
                              className={`tabular-nums text-[13px] font-semibold ${
                                tx.type === 'CR'
                                  ? 'text-[#047857] dark:text-emerald-400'
                                  : 'text-[#B91C1C] dark:text-red-400'
                              }`}
                            >
                              {tx.type === 'CR' ? '+' : '-'}
                              {formatINR(tx.amount)}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination Footer */}
          {sorted.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs dark:border-slate-700 dark:bg-[#1E293B]">
              <div className="flex items-center gap-2 text-[#64748B] dark:text-slate-400">
                <span className="tabular-nums">
                  {startIndex + 1}–{Math.min(startIndex + pageSize, sorted.length)} of{' '}
                  <strong className="text-[#0F172A] dark:text-slate-100">
                    {sorted.length}
                  </strong>
                </span>
                <span className="text-[#E2E8F0] dark:text-slate-700">|</span>
                <label className="inline-flex items-center gap-1.5">
                  <span className="hidden sm:inline">Rows</span>
                  <select
                    aria-label="Rows per page"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-1 text-[11px] font-semibold text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100"
                  >
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                    <option value={100}>100</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <span className="tabular-nums px-2 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Mobile Filters Bottom Sheet */}
      {filtersOpen && (
        <div
          className="animate-fade-in fixed inset-0 z-40 flex items-end justify-center bg-slate-900/45 backdrop-blur-[2px] md:hidden dark:bg-black/65"
          role="dialog"
          aria-modal="true"
          aria-label="Filter transactions"
          onClick={() => setFiltersOpen(false)}
        >
          <div
            className="animate-sheet w-full max-h-[85vh] overflow-y-auto rounded-t-3xl border-t border-[#E2E8F0] bg-white px-5 pt-3 pb-6 shadow-2xl dark:border-slate-700 dark:bg-[#1E293B]"
            style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex justify-center">
              <span className="h-1.5 w-10 rounded-full bg-slate-200 dark:bg-slate-600" />
            </div>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Filters
              </h3>
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="rounded-lg p-1 text-[#64748B] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700"
                aria-label="Close filters"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {filterFormContent}
          </div>
        </div>
      )}

      {/* Unified Transaction Detail Side Panel / Bottom Sheet */}
      <TransactionDetailPanel
        transaction={selectedTx}
        categories={categories}
        possibleMatch={selectedMatch}
        onClose={() => setSelectedTxId(null)}
        onUpdateCategory={onUpdateCategory}
        onApplyAndSaveRule={onApplyAndSaveRule}
        onUpdateNotes={onUpdateNotes}
        onToggleLock={onToggleLock}
        onEditManualTransaction={onEditManualTransaction}
        onDeleteTransaction={onDeleteTransaction}
        onDismissMatch={onDismissMatch}
      />
    </div>
  );
}
