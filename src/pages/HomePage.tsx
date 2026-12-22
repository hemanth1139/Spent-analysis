import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CalendarDays,
  ChevronRight,
  Minus,
  Repeat,
  Store,
  Trash2,
  TrendingDown,
  UploadCloud,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { UNCATEGORIZED_CATEGORY } from '../data/defaults';
import type { CategoryDef, Transaction } from '../types';
import {
  formatDateDisplay,
  formatINR,
  formatINRShort,
  formatMonthLabel,
  formatMonthShort,
  getDaysInMonth,
  getPreviousMonthKey,
  getTodayISO,
} from '../utils/format';
import type { ManualMatchCandidate } from '../utils/manualMatcher';
import { computeTopMerchants } from '../utils/topMerchants';

interface FixedMonthlyBill {
  id: string;
  merchant: string;
  category: string;
  amount: number;
  matchKeywords: string[];
}

const FIXED_MONTHLY_BILLS: FixedMonthlyBill[] = [
  {
    id: 'fixed-lic',
    merchant: 'LIC',
    category: 'Insurance & LIC',
    amount: 1514,
    matchKeywords: ['LIFEINSURANC', 'LIFE INSURANCE', '/LIC', 'LIC'],
  },
  {
    id: 'fixed-invesco-small-cap',
    merchant: 'Invesco Small Cap Fund',
    category: 'Investments',
    amount: 100,
    matchKeywords: ['INVESCO', 'SMALL CAP', 'INDIAN CLEARIN'],
  },
];

function addOneMonthClamped(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const totalMonths = y * 12 + (m - 1) + 1;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(Math.min(d, maxDay)).padStart(2, '0')}`;
}

function diffDaysISO(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromMs = Date.UTC(fy, fm - 1, fd);
  const toMs = Date.UTC(ty, tm - 1, td);
  return Math.round((toMs - fromMs) / (24 * 60 * 60 * 1000));
}

export interface HomePageProps {
  transactions: Transaction[];
  categories: CategoryDef[];
  selectedMonth: string; // 'ALL' or 'YYYY-MM'
  availableMonths: string[];
  onChangeMonth: (month: string) => void;
  excludedCategories: string[];
  isDark: boolean;
  isLoading?: boolean;
  unassignedInvestmentsCount?: number;
  manualMatches: ManualMatchCandidate[];
  onDismissMatch: (pairKey: string) => void;
  onDeleteManualTx: (tx: Transaction) => void;
  onOpenCategoryTransactions: (category: string, month: string) => void;
  onOpenUncategorized: (month: string) => void;
  onOpenInvestments?: () => void;
  onOpenMonthlyEntry?: () => void;
  onLoadMockData?: () => void;
  onOpenUpload: () => void;
  onOpenAdd: () => void;
}

interface TrendDatum {
  monthKey: string;
  label: string;
  spent: number;
  received: number;
  leftOver: number;
}

interface CustomTooltipPayloadItem {
  dataKey?: string | number;
  name?: string;
  value?: number;
  color?: string;
  payload?: TrendDatum;
}

interface TrendTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
}

function TrendTooltip({ active, payload, label }: TrendTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const datum = payload[0]?.payload;
  const leftOver = datum?.leftOver ?? 0;

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs shadow-lg dark:border-[#2A3346] dark:bg-[#181F2E]">
      <p className="mb-1.5 font-semibold text-[#0F172A] dark:text-slate-100">
        {label}
      </p>
      <div className="space-y-1">
        {payload.map((entry) => {
          const val = Number(entry.value ?? 0);
          return (
            <div
              key={String(entry.dataKey ?? entry.name)}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-1.5 text-[#475569] dark:text-slate-300">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.color }}
                />
                {entry.name}
              </span>
              <span className="tabular-nums font-semibold text-[#0F172A] dark:text-slate-100">
                {formatINR(val, { noDecimals: true })}
              </span>
            </div>
          );
        })}

        {datum && (
          <div className="mt-1.5 flex items-center justify-between gap-4 border-t border-[#E2E8F0] pt-1.5 dark:border-[#2A3346]">
            <span className="text-[#475569] dark:text-slate-300">
              {leftOver < 0 ? 'Overspent by' : 'Left over'}
            </span>
            <span
              className={`tabular-nums font-semibold ${
                leftOver >= 0
                  ? 'text-[#047857] dark:text-emerald-400'
                  : 'text-[#B91C1C] dark:text-red-400'
              }`}
            >
              {formatINR(Math.abs(leftOver), {
                noDecimals: true,
                showSign: leftOver > 0,
              })}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function formatShortMonthName(monthKey: string): string {
  if (!/^\d{4}-\d{2}$/.test(monthKey)) return monthKey;
  const [y, m] = monthKey.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
}

function formatDayMonth(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function HomeSkeleton() {
  return (
    <div className="animate-pulse space-y-4 sm:space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="h-11 w-40 rounded-xl bg-slate-200 dark:bg-[#181F2E]" />
          <div className="h-5 w-32 rounded-lg bg-slate-200 dark:bg-[#181F2E]" />
        </div>
        <div className="h-9 w-28 rounded-full bg-slate-200 dark:bg-[#181F2E]" />
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-[1.45fr_1fr_1fr_1fr]">
        <div className="col-span-2 h-32 rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-1 dark:border-[#2A3346] dark:bg-[#181F2E]" />
        <div className="h-28 rounded-xl border border-[#E2E8F0] bg-white p-5 lg:h-32 dark:border-[#2A3346] dark:bg-[#181F2E]" />
        <div className="h-28 rounded-xl border border-[#E2E8F0] bg-white p-5 lg:h-32 dark:border-[#2A3346] dark:bg-[#181F2E]" />
        <div className="col-span-2 h-28 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:col-span-1 lg:h-32 dark:border-[#2A3346] dark:bg-[#181F2E]" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
        <div className="space-y-4 sm:space-y-6 lg:col-span-7">
          <div className="h-72 rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-[#2A3346] dark:bg-[#181F2E]" />
          <div className="h-72 rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-[#2A3346] dark:bg-[#181F2E]" />
        </div>
        <div className="space-y-4 sm:space-y-6 lg:col-span-5">
          <div className="h-56 rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-[#2A3346] dark:bg-[#181F2E]" />
          <div className="h-56 rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-[#2A3346] dark:bg-[#181F2E]" />
          <div className="h-56 rounded-xl border border-[#E2E8F0] bg-white p-6 dark:border-[#2A3346] dark:bg-[#181F2E]" />
        </div>
      </div>
    </div>
  );
}

export function HomePage({
  transactions,
  categories,
  selectedMonth,
  availableMonths,
  onChangeMonth,
  excludedCategories,
  isDark,
  isLoading = false,
  unassignedInvestmentsCount = 0,
  manualMatches,
  onDismissMatch,
  onDeleteManualTx,
  onOpenCategoryTransactions,
  onOpenUncategorized,
  onOpenInvestments,
  onOpenMonthlyEntry,
  onLoadMockData,
  onOpenUpload,
}: HomePageProps) {
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const excludedSet = useMemo(
    () => new Set(excludedCategories),
    [excludedCategories]
  );

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.name, c.color));
    return map;
  }, [categories]);

  // Latest transaction date across all imported/recorded transactions
  const lastDataDate = useMemo(() => {
    let maxDate = '';
    for (const tx of transactions) {
      if (tx.date > maxDate) maxDate = tx.date;
    }
    return maxDate;
  }, [transactions]);

  const monthTransactionsAll = useMemo(() => {
    if (selectedMonth === 'ALL') return transactions;
    return transactions.filter((tx) => tx.monthKey === selectedMonth);
  }, [transactions, selectedMonth]);

  const uncategorizedCount = useMemo(
    () =>
      monthTransactionsAll.filter((tx) => tx.category === UNCATEGORIZED_CATEGORY)
        .length,
    [monthTransactionsAll]
  );

  const monthIncludedTxs = useMemo(
    () => monthTransactionsAll.filter((tx) => !excludedSet.has(tx.category)),
    [monthTransactionsAll, excludedSet]
  );

  const { spent, received, leftOver } = useMemo(() => {
    let totalSpent = 0;
    let totalReceived = 0;
    for (const tx of monthIncludedTxs) {
      if (tx.type === 'DR') totalSpent += tx.amount;
      else totalReceived += tx.amount;
    }
    return {
      spent: totalSpent,
      received: totalReceived,
      leftOver: totalReceived - totalSpent,
    };
  }, [monthIncludedTxs]);

  // Same-days-last-month comparison (based on last imported/recorded date; hidden for All Time)
  const comparison = useMemo(() => {
    if (selectedMonth === 'ALL' || !/^\d{4}-\d{2}$/.test(selectedMonth)) {
      return null;
    }
    const prevMonthKey = getPreviousMonthKey(selectedMonth, 1);
    const prevMonthAll = transactions.filter((tx) => tx.monthKey === prevMonthKey);
    if (prevMonthAll.length === 0) return null;

    let maxDay = 0;
    for (const tx of monthTransactionsAll) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) {
        const day = Number(tx.date.slice(8, 10));
        if (day > maxDay) maxDay = day;
      }
    }
    const cutoffDay = maxDay > 0 ? maxDay : getDaysInMonth(selectedMonth);
    const prevCutoff = Math.min(cutoffDay, getDaysInMonth(prevMonthKey));
    const currentCutoff = Math.min(cutoffDay, getDaysInMonth(selectedMonth));

    let currentSliceSpent = 0;
    const currentByCat = new Map<string, number>();
    for (const tx of monthIncludedTxs) {
      if (tx.type !== 'DR') continue;
      if (/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) {
        const day = Number(tx.date.slice(8, 10));
        if (day > currentCutoff) continue;
      }
      currentSliceSpent += tx.amount;
      currentByCat.set(tx.category, (currentByCat.get(tx.category) ?? 0) + tx.amount);
    }

    let prevSliceSpent = 0;
    const prevByCat = new Map<string, number>();
    for (const tx of prevMonthAll) {
      if (tx.type !== 'DR' || excludedSet.has(tx.category)) continue;
      if (/^\d{4}-\d{2}-\d{2}$/.test(tx.date)) {
        const day = Number(tx.date.slice(8, 10));
        if (day > prevCutoff) continue;
      }
      prevSliceSpent += tx.amount;
      prevByCat.set(tx.category, (prevByCat.get(tx.category) ?? 0) + tx.amount);
    }

    const prevMonthShort = formatShortMonthName(prevMonthKey);
    const rangeLabel =
      prevCutoff === 1
        ? `1 ${prevMonthShort}`
        : `1–${prevCutoff} ${prevMonthShort}`;

    const diff = currentSliceSpent - prevSliceSpent;
    const pct = prevSliceSpent > 0 ? (diff / prevSliceSpent) * 100 : null;

    return {
      rangeLabel,
      currentSliceSpent,
      prevSliceSpent,
      diff,
      pct,
      currentByCat,
      prevByCat,
    };
  }, [selectedMonth, transactions, monthTransactionsAll, monthIncludedTxs, excludedSet]);

  const categoryRows = useMemo(() => {
    const totals = new Map<string, { amount: number; count: number }>();
    for (const tx of monthIncludedTxs) {
      if (tx.type !== 'DR') continue;
      const existing = totals.get(tx.category);
      if (existing) {
        existing.amount += tx.amount;
        existing.count += 1;
      } else {
        totals.set(tx.category, { amount: tx.amount, count: 1 });
      }
    }

    const entries = Array.from(totals.entries())
      .map(([name, stats]) => {
        const color = categoryColorMap.get(name) ?? '#64748B';
        const sharePct = spent > 0 ? Math.round((stats.amount / spent) * 100) : 0;
        let delta:
          | { kind: 'new' }
          | { kind: 'same' }
          | { kind: 'up' | 'down'; pct: number }
          | null = null;

        if (comparison) {
          const currVal = comparison.currentByCat.get(name) ?? 0;
          const prevVal = comparison.prevByCat.get(name) ?? 0;
          if (currVal > 0 && prevVal === 0) {
            delta = { kind: 'new' };
          } else if (prevVal > 0) {
            const pct = ((currVal - prevVal) / prevVal) * 100;
            if (Math.abs(pct) < 0.5) {
              delta = { kind: 'same' };
            } else {
              delta = {
                kind: pct > 0 ? 'up' : 'down',
                pct: Math.abs(Math.round(pct)),
              };
            }
          }
        }

        return {
          name,
          color,
          amount: stats.amount,
          count: stats.count,
          sharePct,
          delta,
        };
      })
      .sort((a, b) => b.amount - a.amount);

    const maxAmount = entries[0]?.amount ?? 0;
    return { entries, maxAmount };
  }, [monthIncludedTxs, categoryColorMap, comparison, spent]);

  // Monthly trend: 6 months on mobile, 12 on laptop
  const monthlyTrendData = useMemo<TrendDatum[]>(() => {
    const map = new Map<string, { spent: number; received: number }>();
    for (const tx of transactions) {
      if (excludedSet.has(tx.category)) continue;
      const bucket = map.get(tx.monthKey) ?? { spent: 0, received: 0 };
      if (tx.type === 'DR') bucket.spent += tx.amount;
      else bucket.received += tx.amount;
      map.set(tx.monthKey, bucket);
    }

    const sorted = Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([monthKey, vals]) => ({
        monthKey,
        label: formatMonthShort(monthKey),
        spent: Math.round(vals.spent * 100) / 100,
        received: Math.round(vals.received * 100) / 100,
        leftOver: Math.round((vals.received - vals.spent) * 100) / 100,
      }));

    const limit = isMobileViewport ? 6 : 12;
    return sorted.slice(-limit);
  }, [transactions, excludedSet, isMobileViewport]);

  // Biggest expenses: top 5 single DR payments in selected month/view
  const biggestExpenses = useMemo(
    () =>
      monthIncludedTxs
        .filter((tx) => tx.type === 'DR')
        .sort((a, b) => b.amount - a.amount || b.date.localeCompare(a.date))
        .slice(0, 5),
    [monthIncludedTxs]
  );

  // Top merchants (top 5)
  const topMerchants = useMemo(
    () =>
      computeTopMerchants(monthTransactionsAll, {
        excludeCategories: excludedSet,
        limit: 5,
      }),
    [monthTransactionsAll, excludedSet]
  );

  // Hardcoded monthly upcoming bills (LIC ₹1,514 + Invesco Small Cap Fund ₹100)
  const { recurringPayments, dueNext30Total } = useMemo(() => {
    const today = getTodayISO();
    const sortedDrTxs = transactions
      .filter((tx) => tx.type === 'DR' && /^\d{4}-\d{2}-\d{2}$/.test(tx.date))
      .sort((a, b) => b.date.localeCompare(a.date));

    const items = FIXED_MONTHLY_BILLS.map((bill) => {
      const matched = sortedDrTxs.find((tx) => {
        const haystack = `${tx.merchant} ${tx.description}`.toUpperCase();
        const matchesKeyword = bill.matchKeywords.some((kw) => haystack.includes(kw));
        if (!matchesKeyword) return false;
        // For broad clearing-house keywords, match near the bill amount
        if (bill.id === 'fixed-invesco-small-cap' && haystack.includes('INDIAN CLEARIN')) {
          return Math.abs(tx.amount - bill.amount) < 1;
        }
        return true;
      });

      const expectedNextDate = matched ? addOneMonthClamped(matched.date) : null;
      const daysUntilNext = expectedNextDate ? diffDaysISO(today, expectedNextDate) : null;
      const isOverdue = daysUntilNext !== null && daysUntilNext < 0;
      const isDueSoon = daysUntilNext !== null && daysUntilNext >= 0 && daysUntilNext <= 7;

      return {
        ...bill,
        expectedNextDate,
        isOverdue,
        isDueSoon,
      };
    });

    const total = FIXED_MONTHLY_BILLS.reduce((sum, bill) => sum + bill.amount, 0);
    return {
      recurringPayments: items,
      dueNext30Total: total,
    };
  }, [transactions]);

  const exclusionLabel = useMemo(() => {
    if (excludedCategories.length === 0) return null;
    if (excludedCategories.length <= 2) {
      return `Excluding: ${excludedCategories.join(', ')}`;
    }
    return `Excluding: ${excludedCategories.length} categories`;
  }, [excludedCategories]);

  if (isLoading) {
    return <HomeSkeleton />;
  }

  // Empty state: Log monthly spending primary button + optional CSV link
  if (transactions.length === 0) {
    return (
      <div className="mx-auto max-w-lg py-12 sm:py-20">
        <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center dark:border-[#2A3346] dark:bg-[#181F2E]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-[#3B82F6] dark:bg-[#3B82F6]/15">
            <CalendarDays className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-[#0F172A] dark:text-slate-100">
            Welcome to Kotak Ledger
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-[#64748B] dark:text-slate-400">
            Enter your monthly spending totals by category at the end of each month to track your finances.
          </p>
          <div className="mt-6 flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={onOpenMonthlyEntry ?? onOpenUpload}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#3B82F6] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-600"
            >
              <CalendarDays className="h-4 w-4" />
              Log monthly spending
            </button>
            <div className="flex flex-wrap items-center justify-center gap-4">
              {onLoadMockData && (
                <button
                  type="button"
                  onClick={onLoadMockData}
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-[#3B82F6] hover:underline"
                >
                  Load mock data
                </button>
              )}
              <button
                type="button"
                onClick={onOpenUpload}
                className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-200"
              >
                <UploadCloud className="h-3.5 w-3.5" />
                Upload bank CSV
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const visibleMatches = manualMatches.slice(0, 3);
  const extraMatches = manualMatches.length - visibleMatches.length;

  const visibleCategories = showAllCategories
    ? categoryRows.entries
    : categoryRows.entries.slice(0, 5);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Manual-vs-imported match warning */}
      {visibleMatches.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-[#FEF3C7]/60 p-4 dark:border-amber-800/60 dark:bg-amber-950/30">
          <div className="flex items-center gap-2 text-[#B45309] dark:text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <h2 className="text-xs font-semibold">
              Possible duplicate manual {manualMatches.length === 1 ? 'entry' : 'entries'}
            </h2>
          </div>
          <div className="mt-3 space-y-2">
            {visibleMatches.map((match) => (
              <div
                key={match.pairKey}
                className="flex flex-col gap-2.5 rounded-xl border border-amber-200/80 bg-white/95 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/50 dark:bg-[#181F2E]"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium text-[#0F172A] dark:text-slate-100">
                    <span>{match.manualTx.description}</span>
                    <span className="mx-1.5 text-[#64748B] dark:text-slate-400">↔</span>
                    <span>{match.importedTx.description}</span>
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#475569] dark:text-slate-400">
                    <span className="tabular-nums font-semibold text-[#0F172A] dark:text-slate-200">
                      {formatINR(match.manualTx.amount, { noDecimals: true })}
                    </span>
                    <span>•</span>
                    <span>
                      {match.dayDiff === 0
                        ? 'Same day'
                        : `${match.dayDiff} ${match.dayDiff === 1 ? 'day' : 'days'} apart`}
                    </span>
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onDismissMatch(match.pairKey)}
                    className="min-h-[44px] rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] sm:min-h-0 dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-200 dark:hover:bg-[#2A3346]/60"
                  >
                    Keep both
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteManualTx(match.manualTx)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-[#B91C1C] transition hover:bg-red-100 sm:min-h-0 dark:bg-red-950/60 dark:text-red-400 dark:hover:bg-red-950"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove manual
                  </button>
                </div>
              </div>
            ))}
          </div>
          {extraMatches > 0 && (
            <p className="mt-2 text-[11px] font-medium text-[#B45309] dark:text-amber-300">
              +{extraMatches} more possible {extraMatches === 1 ? 'match' : 'matches'} hidden until resolved.
            </p>
          )}
        </div>
      )}

      {/* 1. Month selector, "Data up to <date>", and uncategorised pill */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select month"
            value={selectedMonth}
            onChange={(e) => onChangeMonth(e.target.value)}
            className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-semibold text-[#0F172A] outline-none transition focus:border-[#3B82F6] sm:min-h-10 sm:text-xs dark:border-[#2A3346] dark:bg-[#181F2E] dark:text-slate-100"
          >
            <option value="ALL">All Time</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>

          {lastDataDate && (
            <span className="text-xs text-[#64748B] dark:text-slate-400">
              Data up to{' '}
              <strong className="font-semibold text-[#0F172A] dark:text-slate-200">
                {formatDayMonth(lastDataDate)}
              </strong>
            </span>
          )}

          {exclusionLabel && (
            <span
              title={excludedCategories.join(', ')}
              className="hidden items-center rounded-full border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#64748B] sm:inline-flex dark:border-[#2A3346] dark:bg-[#181F2E] dark:text-slate-400"
            >
              {exclusionLabel}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenMonthlyEntry && (
            <button
              type="button"
              onClick={onOpenMonthlyEntry}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#3B82F6] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-600 sm:min-h-9"
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Log month
            </button>
          )}

          {unassignedInvestmentsCount > 0 && onOpenInvestments && (
            <button
              type="button"
              onClick={onOpenInvestments}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-blue-50 px-3.5 py-1.5 text-xs font-semibold text-[#3B82F6] transition hover:bg-blue-100 sm:min-h-9 dark:bg-[#3B82F6]/15 dark:text-blue-400 dark:hover:bg-[#3B82F6]/25"
            >
              <span className="tabular-nums">{unassignedInvestmentsCount}</span>{' '}
              {unassignedInvestmentsCount === 1 ? 'investment to assign' : 'investments to assign'}
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}

          {uncategorizedCount > 0 && (
            <button
              type="button"
              onClick={() => onOpenUncategorized(selectedMonth)}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#FEF3C7] px-3.5 py-1.5 text-xs font-semibold text-[#B45309] transition hover:brightness-95 sm:min-h-9 dark:bg-amber-900/40 dark:text-amber-300"
            >
              <span className="tabular-nums">{uncategorizedCount}</span> uncategorised
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 2 & 3. Four summary tiles: Spent (largest + comparison), Received, Left over, Upcoming bills */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-[1.45fr_1fr_1fr_1fr]">
        {/* Tile 1: Spent (full width on mobile, largest on laptop) */}
        <div className="col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-5 sm:p-6 lg:col-span-1 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Spent
          </p>
          <p className="tabular-nums mt-1.5 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl dark:text-slate-100">
            {formatINR(spent, { noDecimals: true })}
          </p>

          {comparison && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs font-medium">
              {comparison.diff > 0.01 ? (
                <span className="inline-flex items-center gap-1 text-[#B91C1C] dark:text-red-400">
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                  <span className="tabular-nums">
                    {formatINR(comparison.diff, { noDecimals: true })}
                  </span>{' '}
                  more than {comparison.rangeLabel}
                  {comparison.pct !== null && (
                    <span className="tabular-nums rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-red-950/50">
                      +{Math.round(comparison.pct)}%
                    </span>
                  )}
                </span>
              ) : comparison.diff < -0.01 ? (
                <span className="inline-flex items-center gap-1 text-[#047857] dark:text-emerald-400">
                  <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                  <span className="tabular-nums">
                    {formatINR(Math.abs(comparison.diff), { noDecimals: true })}
                  </span>{' '}
                  less than {comparison.rangeLabel}
                  {comparison.pct !== null && (
                    <span className="tabular-nums rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-emerald-950/50">
                      {Math.round(comparison.pct)}%
                    </span>
                  )}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#64748B] dark:text-slate-400">
                  <Minus className="h-3.5 w-3.5 shrink-0" />
                  Same as {comparison.rangeLabel}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Tile 2: Received */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Received
          </p>
          <p className="tabular-nums mt-1.5 text-xl font-bold tracking-tight text-[#047857] sm:text-2xl dark:text-emerald-400">
            {formatINR(received, { noDecimals: true, showSign: true })}
          </p>
        </div>

        {/* Tile 3: Left over (negative shows as "Overspent by ₹X" in red) */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          {leftOver >= 0 ? (
            <>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Left over
              </p>
              <p className="tabular-nums mt-1.5 text-xl font-bold tracking-tight text-[#047857] sm:text-2xl dark:text-emerald-400">
                {formatINR(leftOver, {
                  noDecimals: true,
                  showSign: leftOver > 0,
                })}
              </p>
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-[#B91C1C] dark:text-red-400">
                Left over
              </p>
              <p className="tabular-nums mt-1.5 text-base font-bold tracking-tight text-[#B91C1C] sm:text-lg dark:text-red-400">
                Overspent by {formatINR(Math.abs(leftOver), { noDecimals: true })}
              </p>
            </>
          )}
        </div>

        {/* Tile 4: Upcoming bills (next 30 days) */}
        <div className="col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:col-span-1 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Upcoming bills
          </p>
          <p className="tabular-nums mt-1.5 text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl dark:text-slate-100">
            {formatINR(dueNext30Total, { noDecimals: true })}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
            Next 30 days
          </p>
        </div>
      </section>

      {/* 4 & 5. Two columns below summary on laptop, single column on mobile */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-6">
        {/* Left column: Spending by category, then Monthly trend */}
        <div className="space-y-4 sm:space-y-6 lg:col-span-7">
          {/* Spending by category (top 5 + "See all", amount and %) */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
            <div className="mb-4 flex items-baseline justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Spending by category
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  Tap a category to view its transactions
                </p>
              </div>
              {comparison && (
                <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                  vs {comparison.rangeLabel}
                </span>
              )}
            </div>

            {categoryRows.entries.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#64748B] dark:text-slate-400">
                No spending recorded for this selection.
              </p>
            ) : (
              <>
                <div className="space-y-1">
                  {visibleCategories.map((row) => {
                    const widthPct =
                      categoryRows.maxAmount > 0
                        ? Math.max(2, (row.amount / categoryRows.maxAmount) * 100)
                        : 0;

                    return (
                      <button
                        key={row.name}
                        type="button"
                        onClick={() => onOpenCategoryTransactions(row.name, selectedMonth)}
                        className="group block min-h-[44px] w-full rounded-xl px-2.5 py-2 text-left transition hover:bg-[#F8FAFC] dark:hover:bg-[#2A3346]/40"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: row.color }}
                            />
                            <span className="truncate text-xs font-medium text-[#0F172A] dark:text-slate-100">
                              {row.name}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {row.delta?.kind === 'up' && (
                              <span className="tabular-nums inline-flex items-center gap-0.5 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#B91C1C] dark:bg-red-950/50 dark:text-red-400">
                                <ArrowUpRight className="h-3 w-3" />
                                {row.delta.pct}%
                              </span>
                            )}
                            {row.delta?.kind === 'down' && (
                              <span className="tabular-nums inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#047857] dark:bg-emerald-950/50 dark:text-emerald-400">
                                <ArrowDownRight className="h-3 w-3" />
                                {row.delta.pct}%
                              </span>
                            )}
                            {row.delta?.kind === 'new' && (
                              <span className="inline-flex items-center rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#475569] dark:bg-[#2A3346] dark:text-slate-300">
                                New
                              </span>
                            )}
                            <span className="tabular-nums text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                              {formatINR(row.amount, { noDecimals: true })}
                            </span>
                            <span className="tabular-nums w-9 text-right text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                              {row.sharePct}%
                            </span>
                            <ChevronRight className="h-3.5 w-3.5 text-[#64748B] opacity-50 transition group-hover:translate-x-0.5 group-hover:opacity-100 dark:text-slate-400" />
                          </div>
                        </div>

                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#F8FAFC] dark:bg-[#0F1420]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${widthPct}%`,
                              backgroundColor: row.color,
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>

                {categoryRows.entries.length > 5 && (
                  <button
                    type="button"
                    onClick={() => setShowAllCategories((v) => !v)}
                    className="mt-3 min-h-[44px] w-full rounded-xl border border-[#E2E8F0] py-2 text-xs font-semibold text-[#3B82F6] transition hover:bg-[#F8FAFC] sm:min-h-9 dark:border-[#2A3346] dark:hover:bg-[#2A3346]/40"
                  >
                    {showAllCategories
                      ? 'Show top 5'
                      : `See all (${categoryRows.entries.length})`}
                  </button>
                )}
              </>
            )}
          </section>

          {/* Monthly trend (Spent & Received bars, Left over in tooltip) */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
            <div className="mb-4">
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Monthly trend
              </h2>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                Spent &amp; received across the last {isMobileViewport ? '6' : '12'} months (tap or hover for left over)
              </p>
            </div>

            {monthlyTrendData.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#64748B] dark:text-slate-400">
                No monthly trend data yet.
              </p>
            ) : (
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart
                    data={monthlyTrendData}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={isDark ? '#2A3346' : '#E2E8F0'}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{
                        fontSize: 11,
                        fill: isDark ? '#94A3B8' : '#64748B',
                      }}
                      axisLine={{ stroke: isDark ? '#2A3346' : '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(value: number) => formatINRShort(value)}
                      tick={{
                        fontSize: 11,
                        fill: isDark ? '#94A3B8' : '#64748B',
                      }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<TrendTooltip />} />
                    <Legend
                      wrapperStyle={{
                        fontSize: 12,
                        paddingTop: 10,
                        color: isDark ? '#CBD5E1' : '#475569',
                      }}
                    />
                    <Bar
                      dataKey="spent"
                      name="Spent"
                      fill={isDark ? '#EF4444' : '#B91C1C'}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                    <Bar
                      dataKey="received"
                      name="Received"
                      fill={isDark ? '#10B981' : '#047857'}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={28}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>

        {/* Right column: Recurring payments, Biggest expenses (top 5), Top merchants (top 5) */}
        <div className="space-y-4 sm:space-y-6 lg:col-span-5">
          {/* Recurring payments */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
            <div className="mb-3.5 flex items-center gap-2">
              <Repeat className="h-4 w-4 text-[#64748B] dark:text-slate-400" />
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Recurring payments
              </h2>
            </div>

            {recurringPayments.length === 0 ? (
              <p className="py-5 text-center text-xs text-[#64748B] dark:text-slate-400">
                No repeating bills or subscriptions detected yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A3346]">
                {recurringPayments.map((item) => {
                  const notInStatementYet =
                    item.isOverdue &&
                    Boolean(lastDataDate) &&
                    Boolean(item.expectedNextDate) &&
                    item.expectedNextDate! > lastDataDate;

                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-xs font-medium text-[#0F172A] dark:text-slate-100">
                            {item.merchant}
                          </p>
                          <span className="rounded-full bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-medium text-[#475569] ring-1 ring-[#E2E8F0] dark:bg-[#0F1420] dark:text-slate-300 dark:ring-[#2A3346]">
                            Monthly
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="h-3 w-3" />
                            {item.expectedNextDate
                              ? `Next ${formatDateDisplay(item.expectedNextDate)}`
                              : item.category}
                          </span>
                          {notInStatementYet ? (
                            <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#475569] dark:bg-[#2A3346] dark:text-slate-300">
                              Not in statement yet
                            </span>
                          ) : item.isOverdue ? (
                            <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#B91C1C] dark:bg-red-950/50 dark:text-red-400">
                              Overdue
                            </span>
                          ) : item.isDueSoon ? (
                            <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309] dark:bg-amber-900/40 dark:text-amber-300">
                              Due soon
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <span className="tabular-nums shrink-0 text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                        {formatINR(item.amount, { noDecimals: true })}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Biggest expenses (top 5) */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
            <div className="mb-3.5 flex items-center gap-2">
              <TrendingDown className="h-4 w-4 text-[#B91C1C] dark:text-red-400" />
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Biggest expenses
              </h2>
            </div>

            {biggestExpenses.length === 0 ? (
              <p className="py-5 text-center text-xs text-[#64748B] dark:text-slate-400">
                No expenses in this period.
              </p>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A3346]">
                {biggestExpenses.map((tx) => {
                  const dotColor = categoryColorMap.get(tx.category) ?? '#64748B';
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      onClick={() => onOpenCategoryTransactions(tx.category, selectedMonth)}
                      className="flex min-h-[44px] w-full items-center justify-between gap-3 py-2.5 text-left transition first:pt-0 last:pb-0 hover:opacity-80"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-[#0F172A] dark:text-slate-100">
                          {tx.merchant || tx.description}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400">
                          <span>{formatDateDisplay(tx.date)}</span>
                          <span>•</span>
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: dotColor }}
                          />
                          <span className="truncate">{tx.category}</span>
                        </p>
                      </div>
                      <span className="tabular-nums shrink-0 text-xs font-semibold text-[#B91C1C] dark:text-red-400">
                        {formatINR(tx.amount, { noDecimals: true })}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Top merchants (top 5) */}
          <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
            <div className="mb-3.5 flex items-center gap-2">
              <Store className="h-4 w-4 text-[#64748B] dark:text-slate-400" />
              <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Top merchants
              </h2>
            </div>

            {topMerchants.length === 0 ? (
              <p className="py-5 text-center text-xs text-[#64748B] dark:text-slate-400">
                No merchants in this period.
              </p>
            ) : (
              <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A3346]">
                {topMerchants.map((entry) => (
                  <div
                    key={entry.merchant}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[#0F172A] dark:text-slate-100">
                        {entry.merchant}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                        <span className="tabular-nums">{entry.count}</span>{' '}
                        {entry.count === 1 ? 'payment' : 'payments'}
                        <span className="mx-1.5">•</span>
                        <span className="tabular-nums">
                          {entry.sharePercent.toFixed(1)}%
                        </span>{' '}
                        share
                      </p>
                    </div>
                    <span className="tabular-nums shrink-0 text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                      {formatINR(entry.totalAmount, { noDecimals: true })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
