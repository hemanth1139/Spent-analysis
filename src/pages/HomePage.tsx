import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarPlus,
  ChevronRight,
  Minus,
  TrendingUp,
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
import { INCOME_CATEGORY } from '../data/defaults';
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
  onOpenMonthlyEntry: () => void;
  onOpenInvestments: () => void;
}

interface TrendDatum {
  monthKey: string;
  label: string;
  spent: number;
  received: number;
  leftOver: number;
}

interface TooltipItem {
  dataKey?: string | number;
  name?: string;
  value?: number;
  color?: string;
  payload?: TrendDatum;
}

function TrendTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  const leftOver = datum?.leftOver ?? 0;

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs shadow-lg dark:border-[#2A3346] dark:bg-[#181F2E]">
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
              {formatINR(Math.abs(leftOver), { noDecimals: true })}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export function HomePage({
  transactions,
  categories,
  investments,
  selectedMonth,
  availableMonths,
  onChangeMonth,
  isDark,
  onOpenMonthlyEntry,
  onOpenInvestments,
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

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.name, c.color));
    return map;
  }, [categories]);

  const monthTxs = useMemo(() => {
    if (selectedMonth === 'ALL') return transactions;
    return transactions.filter((tx) => tx.monthKey === selectedMonth);
  }, [transactions, selectedMonth]);

  const { spent, received, leftOver } = useMemo(() => {
    let totalSpent = 0;
    let totalReceived = 0;
    for (const tx of monthTxs) {
      if (tx.type === 'DR') totalSpent += tx.amount;
      else if (tx.type === 'CR' || tx.category === INCOME_CATEGORY) totalReceived += tx.amount;
    }
    return {
      spent: totalSpent,
      received: totalReceived,
      leftOver: totalReceived - totalSpent,
    };
  }, [monthTxs]);

  // Comparison with the previous saved month (hidden for All Time)
  const comparison = useMemo(() => {
    if (selectedMonth === 'ALL') return null;
    const idx = availableMonths.indexOf(selectedMonth);
    if (idx === -1 || idx + 1 >= availableMonths.length) return null;
    const prevMonthKey = availableMonths[idx + 1];
    let prevSpent = 0;
    for (const tx of transactions) {
      if (tx.monthKey === prevMonthKey && tx.type === 'DR') {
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
  }, [selectedMonth, availableMonths, transactions, spent]);

  const categoryRows = useMemo(() => {
    const totals = new Map<string, number>();
    for (const tx of monthTxs) {
      if (tx.type !== 'DR') continue;
      totals.set(tx.category, (totals.get(tx.category) ?? 0) + tx.amount);
    }

    const entries = Array.from(totals.entries())
      .map(([name, amount]) => ({
        name,
        color: categoryColorMap.get(name) ?? '#64748B',
        amount,
        sharePct: spent > 0 ? Math.round((amount / spent) * 100) : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    return { entries, maxAmount: entries[0]?.amount ?? 0 };
  }, [monthTxs, categoryColorMap, spent]);

  const monthlyTrendData = useMemo<TrendDatum[]>(() => {
    const map = new Map<string, { spent: number; received: number }>();
    for (const tx of transactions) {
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
        spent: Math.round(vals.spent),
        received: Math.round(vals.received),
        leftOver: Math.round(vals.received - vals.spent),
      }));

    return sorted.slice(-(isMobileViewport ? 6 : 12));
  }, [transactions, isMobileViewport]);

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
        <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center dark:border-[#2A3346] dark:bg-[#181F2E]">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-[#6D28D9] dark:bg-[#8B5CF6]/15 dark:text-[#8B5CF6]">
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
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#6D28D9] px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED]"
            >
              <CalendarPlus className="h-4 w-4" />
              Add this month
            </button>
          </div>
        </div>
      </div>
    );
  }

  const visibleCategories = showAllCategories
    ? categoryRows.entries
    : categoryRows.entries.slice(0, 5);

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Month selector + Edit Month button */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <select
          aria-label="Select month"
          value={selectedMonth}
          onChange={(e) => onChangeMonth(e.target.value)}
          className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-sm font-semibold text-[#0F172A] outline-none transition focus:border-[#6D28D9] sm:min-h-10 sm:text-xs dark:border-[#2A3346] dark:bg-[#181F2E] dark:text-slate-100 dark:focus:border-[#8B5CF6]"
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
          onClick={onOpenMonthlyEntry}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5B21B6] sm:min-h-9 dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED]"
        >
          <CalendarPlus className="h-3.5 w-3.5" />
          Edit month
        </button>
      </div>

      {/* Summary Tiles: Spent, Received, Left over + Small Investments Card */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        {/* Spent */}
        <div className="col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-1 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Spent
          </p>
          <p className="tabular-nums mt-1.5 text-3xl font-bold tracking-tight text-[#0F172A] sm:text-4xl dark:text-slate-100">
            {formatINR(spent, { noDecimals: true })}
          </p>

          {comparison && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs font-medium">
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

        {/* Received */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Received
          </p>
          <p className="tabular-nums mt-1.5 text-xl font-bold tracking-tight text-[#047857] sm:text-2xl dark:text-emerald-400">
            {formatINR(received, { noDecimals: true })}
          </p>
        </div>

        {/* Left over */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          {leftOver >= 0 ? (
            <>
              <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                Left over
              </p>
              <p className="tabular-nums mt-1.5 text-xl font-bold tracking-tight text-[#047857] sm:text-2xl dark:text-emerald-400">
                {formatINR(leftOver, { noDecimals: true })}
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

        {/* Small Investments Card */}
        <button
          type="button"
          onClick={onOpenInvestments}
          className="col-span-2 flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-4 text-left transition hover:border-[#6D28D9] sm:col-span-1 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E] dark:hover:border-[#8B5CF6]"
        >
          <div className="flex w-full items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400">
              <TrendingUp className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#8B5CF6]" />
              Invested
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-[#64748B]" />
          </div>
          <div className="mt-1.5">
            <p className="tabular-nums text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl dark:text-slate-100">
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

      {/* Two Columns: Spending by Category + Monthly Trend */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-6">
        {/* Spending by category */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 lg:col-span-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <h2 className="mb-4 text-sm font-semibold text-[#0F172A] dark:text-slate-100">
            Spending by category
          </h2>

          {categoryRows.entries.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B] dark:text-slate-400">
              No spending recorded for this selection.
            </p>
          ) : (
            <>
              <div className="space-y-3">
                {visibleCategories.map((row) => {
                  const widthPct =
                    categoryRows.maxAmount > 0
                      ? Math.max(2, (row.amount / categoryRows.maxAmount) * 100)
                      : 0;
                  return (
                    <div key={row.name}>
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
                          <span className="tabular-nums text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                            {formatINR(row.amount, { noDecimals: true })}
                          </span>
                          <span className="tabular-nums w-9 text-right text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                            {row.sharePct}%
                          </span>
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
                    </div>
                  );
                })}
              </div>

              {categoryRows.entries.length > 5 && (
                <button
                  type="button"
                  onClick={() => setShowAllCategories((v) => !v)}
                  className="mt-4 min-h-[44px] w-full rounded-xl border border-[#E2E8F0] py-2 text-xs font-semibold text-[#6D28D9] transition hover:bg-[#F8FAFC] sm:min-h-9 dark:border-[#2A3346] dark:text-[#8B5CF6] dark:hover:bg-[#2A3346]/40"
                >
                  {showAllCategories
                    ? 'Show top 5'
                    : `See all (${categoryRows.entries.length})`}
                </button>
              )}
            </>
          )}
        </section>

        {/* Monthly trend */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 lg:col-span-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Monthly trend
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Spent vs Received
            </p>
          </div>

          {monthlyTrendData.length === 0 ? (
            <p className="py-10 text-center text-xs text-[#64748B] dark:text-slate-400">
              No monthly data yet.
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
                    fill={isDark ? '#8B5CF6' : '#6D28D9'}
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
    </div>
  );
}
