import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Minus,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { INCOME_CATEGORY } from '../data/defaults';
import { useIsMobile } from '../hooks/useIsMobile';
import type { CategoryDef, InvestmentHolding, Transaction } from '../types';
import {
  formatINR,
  formatINRShort,
  formatMonthLabel,
  formatMonthShort,
} from '../utils/format';

export interface HomePageProps {
  transactions: Transaction[];
  categories: CategoryDef[];
  investments: InvestmentHolding[];
  selectedMonth: string; // 'ALL' or 'YYYY-MM'
  availableMonths: string[];
  onChangeMonth: (month: string) => void;
  isDark: boolean;
  includeWealthInSpent: boolean;
  onToggleWealthInSpent: () => void;
  onOpenMonthlyEntry: () => void;
  onOpenInvestments: () => void;
}

const WEALTH_SPEND_CATEGORIES = new Set(['Investments', 'Insurance & LIC']);

interface TrendDatum {
  monthKey: string;
  label: string;
  spent: number;
  received: number;
  leftOver: number;
}

interface DonutSlice {
  name: string;
  value: number;
  pct: number;
  color: string;
}

interface GenericTooltipEntry {
  dataKey?: string | number;
  name?: string;
  value?: number;
  color?: string;
  payload?: TrendDatum & DonutSlice;
}

function SpentReceivedTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: GenericTooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  const leftOver = datum?.leftOver ?? 0;

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs shadow-lg dark:border-[#2B261C] dark:bg-[#16140F]">
      <p className="mb-1.5 font-semibold text-[#0F172A] dark:text-slate-100">
        {label}
      </p>
      <div className="space-y-1">
        {payload.map((entry) => (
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
              {formatINR(Number(entry.value ?? 0), { noDecimals: true })}
            </span>
          </div>
        ))}
        {datum && (
          <div className="mt-1.5 flex items-center justify-between gap-4 border-t border-[#E2E8F0] pt-1.5 dark:border-[#2B261C]">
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
              {formatINR(Math.abs(leftOver), { noDecimals: true })}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function DonutTooltip({
  active,
  payload,
  otherItems,
}: {
  active?: boolean;
  payload?: GenericTooltipEntry[];
  otherItems?: Array<{ name: string; value: number; color: string }>;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const slice = payload[0]?.payload;
  if (!slice) return null;

  const isOther = slice.name === 'Other' && otherItems && otherItems.length > 0;

  return (
    <div className="max-w-[220px] rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs shadow-lg dark:border-[#2B261C] dark:bg-[#16140F]">
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: slice.color }}
        />
        <span className="font-semibold text-[#0F172A] dark:text-slate-100">
          {slice.name}
        </span>
      </div>
      <p className="tabular-nums mt-1 font-bold text-[#0F172A] dark:text-slate-100">
        {formatINR(slice.value, { noDecimals: true })}{' '}
        <span className="font-medium text-[#64748B] dark:text-slate-400">
          ({slice.pct}%)
        </span>
      </p>
      {isOther && (
        <div className="mt-1.5 space-y-1 border-t border-[#E2E8F0] pt-1.5 dark:border-[#2B261C]">
          {otherItems.map((item) => (
            <div
              key={item.name}
              className="flex items-center justify-between gap-3"
            >
              <span className="flex min-w-0 items-center gap-1.5 text-[#475569] dark:text-slate-300">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
                <span className="truncate">{item.name}</span>
              </span>
              <span className="tabular-nums shrink-0 font-medium text-[#0F172A] dark:text-slate-100">
                {formatINR(item.value, { noDecimals: true })}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function HomePage({
  transactions,
  categories,
  investments,
  selectedMonth,
  availableMonths,
  isDark,
  includeWealthInSpent,
  onToggleWealthInSpent,
  onOpenMonthlyEntry,
  onOpenInvestments,
}: HomePageProps) {
  const isMobile = useIsMobile();
  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.name, c.color));
    return map;
  }, [categories]);

  const excludedSpendCatNames = useMemo(() => {
    const set = new Set<string>();
    for (const c of categories) {
      if (c.excludeFromSpend) set.add(c.name);
    }
    if (!includeWealthInSpent) {
      WEALTH_SPEND_CATEGORIES.forEach((n) => set.add(n));
    }
    return set;
  }, [categories, includeWealthInSpent]);

  const countsAsSpend = useMemo(() => {
    return (tx: Transaction) =>
      tx.type === 'DR' && !excludedSpendCatNames.has(tx.category);
  }, [excludedSpendCatNames]);

  const monthTxs = useMemo(() => {
    if (selectedMonth === 'ALL') return transactions;
    return transactions.filter((tx) => tx.monthKey === selectedMonth);
  }, [transactions, selectedMonth]);

  const { spent, received, leftOver } = useMemo(() => {
    let totalSpent = 0;
    let totalReceived = 0;
    for (const tx of monthTxs) {
      if (countsAsSpend(tx)) totalSpent += tx.amount;
      else if (tx.type === 'CR' || tx.category === INCOME_CATEGORY) {
        totalReceived += tx.amount;
      }
    }
    return {
      spent: totalSpent,
      received: totalReceived,
      leftOver: totalReceived - totalSpent,
    };
  }, [monthTxs, countsAsSpend]);

  // Comparison with previous saved month
  const prevMonthKey = useMemo(() => {
    if (selectedMonth === 'ALL') return null;
    const idx = availableMonths.indexOf(selectedMonth);
    if (idx === -1 || idx + 1 >= availableMonths.length) return null;
    return availableMonths[idx + 1];
  }, [selectedMonth, availableMonths]);

  const comparison = useMemo(() => {
    if (!prevMonthKey) return null;
    let prevSpent = 0;
    for (const tx of transactions) {
      if (tx.monthKey === prevMonthKey && countsAsSpend(tx)) {
        prevSpent += tx.amount;
      }
    }
    const diff = spent - prevSpent;
    const pct = prevSpent > 0 ? (diff / prevSpent) * 100 : null;
    return {
      prevLabel: formatMonthShort(prevMonthKey),
      diff,
      pct,
    };
  }, [prevMonthKey, transactions, spent, countsAsSpend]);

  // 1. Donut data: Top 5 categories + "Other" (excludes wealth categories when toggle is off)
  const { donutSlices, otherItems } = useMemo(() => {
    const totals = new Map<string, number>();
    for (const tx of monthTxs) {
      if (!countsAsSpend(tx)) continue;
      totals.set(tx.category, (totals.get(tx.category) ?? 0) + tx.amount);
    }

    const sorted = Array.from(totals.entries())
      .map(([name, value]) => ({
        name,
        value,
        color: categoryColorMap.get(name) ?? '#C9A22E',
      }))
      .sort((a, b) => b.value - a.value);

    if (sorted.length === 0) return { donutSlices: [] as DonutSlice[], otherItems: [] as typeof sorted };

    const top5 = sorted.slice(0, 5);
    const rest = sorted.slice(5);
    const restSum = rest.reduce((s, r) => s + r.value, 0);

    const combined =
      restSum > 0
        ? [...top5, { name: 'Other', value: restSum, color: '#94A3B8' }]
        : top5;

    return {
      donutSlices: combined.map((item) => ({
        ...item,
        pct: spent > 0 ? Math.round((item.value / spent) * 100) : 0,
      })),
      otherItems: rest,
    };
  }, [monthTxs, categoryColorMap, spent, countsAsSpend]);

  const [otherExpanded, setOtherExpanded] = useState(false);

  const hasMultipleMonths = availableMonths.length >= 2;

  // 2. Bars: Spent vs Received by month
  const monthlyTrendData = useMemo<TrendDatum[]>(() => {
    const map = new Map<string, { spent: number; received: number }>();
    for (const tx of transactions) {
      const bucket = map.get(tx.monthKey) ?? { spent: 0, received: 0 };
      if (countsAsSpend(tx)) bucket.spent += tx.amount;
      else if (tx.type === 'CR' || tx.category === INCOME_CATEGORY) {
        bucket.received += tx.amount;
      }
      map.set(tx.monthKey, bucket);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([monthKey, vals]) => ({
        monthKey,
        label: formatMonthShort(monthKey),
        spent: Math.round(vals.spent),
        received: Math.round(vals.received),
        leftOver: Math.round(vals.received - vals.spent),
      }));
  }, [transactions, countsAsSpend]);

  // Spending by category across ALL recorded months (true-spend filtered)
  const allTimeCategoryData = useMemo(() => {
    const totals = new Map<string, number>();
    for (const tx of transactions) {
      if (!countsAsSpend(tx)) continue;
      totals.set(tx.category, (totals.get(tx.category) ?? 0) + tx.amount);
    }
    return Array.from(totals.entries())
      .map(([name, value]) => ({
        name,
        value: Math.round(value),
        color: categoryColorMap.get(name) ?? '#C9A22E',
      }))
      .sort((a, b) => b.value - a.value);
  }, [transactions, countsAsSpend, categoryColorMap]);

  const { totalInvested, licTotal } = useMemo(() => {
    let inv = 0;
    let lic = 0;
    for (const item of investments) {
      if (item.kind === 'lic') lic += item.amount;
      else inv += item.amount;
    }
    return { totalInvested: inv, licTotal: lic };
  }, [investments]);

  if (transactions.length === 0) {
    return (
      <div className="mx-auto max-w-lg py-12 sm:py-20">
        <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center dark:border-[#2B261C] dark:bg-[#16140F]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5ECD2] text-[#8A6D1F] dark:bg-[#E7C86A]/15 dark:text-[#E7C86A]">
            <CalendarPlus className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-[#0F172A] dark:text-slate-100">
            No monthly entries yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-[#64748B] dark:text-slate-400">
            Add your spending totals for this month to see your breakdown and trends.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={onOpenMonthlyEntry}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-6 py-2.5 text-sm font-semibold text-[#1C1503] shadow-xs transition hover:bg-[#C9A22E] dark:bg-[#E7C86A] dark:hover:bg-[#F0D78C] dark:text-[#1C1503]"
            >
              <CalendarPlus className="h-4 w-4" />
              Add this month
            </button>
          </div>
        </div>
      </div>
    );
  }

  const spentColor = isDark ? '#E7C86A' : '#B8860B';
  const receivedColor = isDark ? '#7A7264' : '#3F3A33';
  const axisTickColor = isDark ? '#A8A29E' : '#78716C';
  const gridColor = isDark ? '#2B261C' : '#E2E8F0';

  const allTimeLabelWidth = Math.min(
    140,
    Math.max(84, ...allTimeCategoryData.map((r) => r.name.length * 6.5))
  );
  const allTimeMobileHeight = Math.min(
    520,
    allTimeCategoryData.length * 36 + 44
  );
  const monthlyMobileHeight = Math.min(
    560,
    monthlyTrendData.length * 36 + 44
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Wealth-in-spend toggle (month selector lives in the top header) */}
      <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 dark:border-[#2B261C] dark:bg-[#16140F]">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
            Include Investments &amp; LIC in Spent
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
            {includeWealthInSpent
              ? 'Investments & LIC count toward Spent'
              : 'Off — wealth-building excluded from Spent & category chart'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={includeWealthInSpent}
          aria-label="Include Investments & LIC in Spent"
          onClick={onToggleWealthInSpent}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
            includeWealthInSpent
              ? 'bg-[#D4AF37] dark:bg-[#E7C86A]'
              : 'bg-slate-300 dark:bg-[#2B261C]'
          }`}
        >
          <span
            className="inline-block h-[18px] w-[18px] rounded-full bg-[#1C1503] shadow transition-transform"
            style={{
              transform: includeWealthInSpent
                ? 'translateX(22px)'
                : 'translateX(4px)',
            }}
          />
        </button>
      </div>

      {/* Summary Tiles: 4 equal KPI cards */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="h-full rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2B261C] dark:bg-[#16140F]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Spent
          </p>
          <p className="tabular-nums mt-1.5 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-4xl dark:text-slate-100">
            {formatINR(spent, { noDecimals: true })}
          </p>

          {comparison && (
            <div className="mt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-medium sm:text-xs">
              {comparison.diff > 0 ? (
                <span className="inline-flex items-center gap-1 text-[#B91C1C] dark:text-red-400">
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                  <span className="tabular-nums">
                    {formatINR(comparison.diff, { noDecimals: true })}
                  </span>{' '}
                  more than {comparison.prevLabel}
                  {comparison.pct !== null && (
                    <span className="tabular-nums rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-red-950/50">
                      +{Math.round(comparison.pct)}%
                    </span>
                  )}
                </span>
              ) : comparison.diff < 0 ? (
                <span className="inline-flex items-center gap-1 text-[#047857] dark:text-emerald-400">
                  <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                  <span className="tabular-nums">
                    {formatINR(Math.abs(comparison.diff), { noDecimals: true })}
                  </span>{' '}
                  less than {comparison.prevLabel}
                  {comparison.pct !== null && (
                    <span className="tabular-nums rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold dark:bg-emerald-950/50">
                      {Math.round(comparison.pct)}%
                    </span>
                  )}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[#64748B] dark:text-slate-400">
                  <Minus className="h-3.5 w-3.5 shrink-0" />
                  Same as {comparison.prevLabel}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="h-full rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2B261C] dark:bg-[#16140F]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Received
          </p>
          <p className="tabular-nums mt-1.5 text-lg font-bold tracking-tight text-[#047857] sm:text-2xl dark:text-emerald-400">
            {formatINR(received, { noDecimals: true })}
          </p>
        </div>

        <div className="h-full rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2B261C] dark:bg-[#16140F]">
          {leftOver >= 0 ? (
            <>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Left over
              </p>
              <p className="tabular-nums mt-1.5 text-lg font-bold tracking-tight text-[#047857] sm:text-2xl dark:text-emerald-400">
                {formatINR(leftOver, { noDecimals: true })}
              </p>
            </>
          ) : (
            <>
              <p className="text-xs font-medium text-[#B91C1C] dark:text-red-400">
                Left over
              </p>
              <p className="tabular-nums mt-1.5 text-sm font-bold tracking-tight text-[#B91C1C] sm:text-lg dark:text-red-400">
                Overspent by {formatINR(Math.abs(leftOver), { noDecimals: true })}
              </p>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onOpenInvestments}
          className="flex h-full min-h-[44px] flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4 text-left transition hover:border-[#C9A22E] sm:p-5 dark:border-[#2B261C] dark:bg-[#16140F] dark:hover:border-[#E7C86A]"
        >
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400">
              <TrendingUp className="h-3.5 w-3.5 text-[#8A6D1F] dark:text-[#E7C86A]" />
              Invested
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" />
          </div>
          <div className="mt-1.5">
            <p className="tabular-nums text-lg font-bold tracking-tight text-[#0F172A] sm:text-2xl dark:text-slate-100">
              {formatINR(totalInvested, { noDecimals: true })}
            </p>
            {licTotal > 0 && (
              <p className="tabular-nums mt-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                + {formatINR(licTotal, { noDecimals: true })} LIC paid
              </p>
            )}
          </div>
        </button>
      </section>

      {/* Row 1: 1. Donut + 2. Spent vs Received Bars */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
        {/* 1. Donut: Spending by category (Top 5 + Other, total in centre) */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2B261C] dark:bg-[#16140F]">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Spending by category
            </h2>
            <span className="text-[11px] text-[#64748B] dark:text-slate-400">
              {formatMonthLabel(selectedMonth)}
            </span>
          </div>

          {donutSlices.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#64748B] dark:text-slate-400">
              No spending recorded for this selection.
            </p>
          ) : (
            <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[200px_1fr]">
              <div className="relative mx-auto h-[200px] w-[200px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutSlices}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={88}
                      paddingAngle={2}
                      stroke="none"
                      className="cursor-pointer"
                      onClick={(entry) => {
                        const name = (entry as { name?: string })?.name;
                        if (name === 'Other') setOtherExpanded((v) => !v);
                      }}
                    >
                      {donutSlices.map((slice) => (
                        <Cell key={slice.name} fill={slice.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      content={<DonutTooltip otherItems={otherItems} />}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-medium uppercase tracking-wide text-[#64748B] dark:text-slate-400">
                    Spent
                  </span>
                  <span className="tabular-nums mt-0.5 text-sm font-bold text-[#0F172A] dark:text-slate-100">
                    {formatINR(spent, { noDecimals: true })}
                  </span>
                </div>
              </div>

              <div className="space-y-1.5">
                {donutSlices.map((slice) => {
                  const isOtherExpandable =
                    slice.name === 'Other' && otherItems.length > 0;
                  return (
                    <div key={slice.name}>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: slice.color }}
                          />
                          {isOtherExpandable ? (
                            <button
                              type="button"
                              onClick={() => setOtherExpanded((v) => !v)}
                              className="flex min-w-0 items-center gap-1 truncate font-medium text-[#0F172A] dark:text-slate-100"
                              aria-expanded={otherExpanded}
                            >
                              <span className="truncate">{slice.name}</span>
                              {otherExpanded ? (
                                <ChevronUp className="h-3 w-3 shrink-0 text-[#64748B]" />
                              ) : (
                                <ChevronDown className="h-3 w-3 shrink-0 text-[#64748B]" />
                              )}
                            </button>
                          ) : (
                            <span className="truncate font-medium text-[#0F172A] dark:text-slate-100">
                              {slice.name}
                            </span>
                          )}
                        </div>
                        <span className="tabular-nums shrink-0 font-semibold text-[#0F172A] dark:text-slate-100">
                          {formatINR(slice.value, { noDecimals: true })}{' '}
                          <span className="font-normal text-[#64748B] dark:text-slate-400">
                            ({slice.pct}%)
                          </span>
                        </span>
                      </div>

                      {isOtherExpandable && otherExpanded && (
                        <div className="ml-4.5 mt-1 space-y-1 border-l-2 border-slate-200 pl-3 dark:border-[#2B261C]">
                          {otherItems.map((item) => (
                            <div
                              key={item.name}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="flex min-w-0 items-center gap-1.5 text-[#475569] dark:text-slate-400">
                                <span
                                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: item.color }}
                                />
                                <span className="truncate">{item.name}</span>
                              </span>
                              <span className="tabular-nums shrink-0 font-medium text-[#0F172A] dark:text-slate-200">
                                {formatINR(item.value, { noDecimals: true })}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* 2. Spending by category — all recorded months */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2B261C] dark:bg-[#16140F]">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Spending by category
            </h2>
            <span className="text-[11px] text-[#64748B] dark:text-slate-400">
              All months
            </span>
          </div>

          {allTimeCategoryData.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#64748B] dark:text-slate-400">
              No spending recorded yet.
            </p>
          ) : (
            <div
              className="w-full"
              style={{ height: isMobile ? allTimeMobileHeight : 300 }}
            >
              <ResponsiveContainer width="100%" height="100%">
                {isMobile ? (
                  <BarChart
                    data={allTimeCategoryData}
                    layout="vertical"
                    margin={{ top: 4, right: 40, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      horizontal={false}
                      stroke={gridColor}
                    />
                    <XAxis
                      type="number"
                      tickFormatter={(v: number) => formatINRShort(v)}
                      tick={{ fontSize: 10, fill: axisTickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={allTimeLabelWidth}
                      tick={{ fontSize: 10, fill: axisTickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0)
                          return null;
                        const row = payload[0]?.payload as
                          | { name?: string; value?: number; color?: string }
                          | undefined;
                        if (!row) return null;
                        return (
                          <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs shadow-lg dark:border-[#2B261C] dark:bg-[#16140F]">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: row.color }}
                              />
                              <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                                {row.name}
                              </span>
                            </div>
                            <p className="tabular-nums mt-1 font-bold text-[#0F172A] dark:text-slate-100">
                              {formatINR(row.value ?? 0, { noDecimals: true })}
                            </p>
                          </div>
                        );
                      }}
                    />
                    <Bar
                      dataKey="value"
                      name="Spent"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={18}
                    >
                      {allTimeCategoryData.map((row) => (
                        <Cell key={row.name} fill={row.color} />
                      ))}
                    </Bar>
                  </BarChart>
                ) : (
                <BarChart
                  data={allTimeCategoryData}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: axisTickColor }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                    interval={0}
                    angle={-35}
                    textAnchor="end"
                    height={60}
                  />
                  <YAxis
                    tickFormatter={(v: number) => formatINRShort(v)}
                    tick={{ fontSize: 11, fill: axisTickColor }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const row = payload[0]?.payload as
                        | { name?: string; value?: number; color?: string }
                        | undefined;
                      if (!row) return null;
                      return (
                        <div className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs shadow-lg dark:border-[#2B261C] dark:bg-[#16140F]">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: row.color }}
                            />
                            <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                              {row.name}
                            </span>
                          </div>
                          <p className="tabular-nums mt-1 font-bold text-[#0F172A] dark:text-slate-100">
                            {formatINR(row.value ?? 0, { noDecimals: true })}
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="value"
                    name="Spent"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={36}
                  >
                    {allTimeCategoryData.map((row) => (
                      <Cell key={row.name} fill={row.color} />
                    ))}
                  </Bar>
                </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* 3. Bars: Spent vs Received by month */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2B261C] dark:bg-[#16140F]">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Spent vs Received
            </h2>
            {hasMultipleMonths && (
              <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                All months
              </span>
            )}
          </div>

          {!hasMultipleMonths ? (
            <div className="flex h-[220px] items-center justify-center text-center">
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Add one more month to see trends
              </p>
            </div>
          ) : (
            <div
              className="w-full"
              style={{ height: isMobile ? monthlyMobileHeight : 220 }}
            >
              <ResponsiveContainer width="100%" height="100%">
                {isMobile ? (
                  <ComposedChart
                    data={monthlyTrendData}
                    layout="vertical"
                    margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      horizontal={false}
                      stroke={gridColor}
                    />
                    <XAxis
                      type="number"
                      tickFormatter={(v: number) => formatINRShort(v)}
                      tick={{ fontSize: 10, fill: axisTickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={52}
                      tick={{ fontSize: 10, fill: axisTickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<SpentReceivedTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 11, paddingTop: 8 }} />
                    <Bar
                      dataKey="spent"
                      name="Spent"
                      fill={spentColor}
                      radius={[0, 4, 4, 0]}
                      maxBarSize={12}
                    />
                    <Bar
                      dataKey="received"
                      name="Received"
                      fill={receivedColor}
                      radius={[0, 4, 4, 0]}
                      maxBarSize={12}
                    />
                  </ComposedChart>
                ) : (
                <ComposedChart
                  data={monthlyTrendData}
                  margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: axisTickColor }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v: number) => formatINRShort(v)}
                    tick={{ fontSize: 11, fill: axisTickColor }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<SpentReceivedTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                  <Bar
                    dataKey="spent"
                    name="Spent"
                    fill={spentColor}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                  <Bar
                    dataKey="received"
                    name="Received"
                    fill={receivedColor}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={24}
                  />
                </ComposedChart>
                )}
              </ResponsiveContainer>
            </div>
          )}
        </section>
    </div>
  );
}
