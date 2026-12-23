import { Wallet } from 'lucide-react';
import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  CategoryDef,
  InvestmentHolding,
  Transaction,
} from '../types';
import {
  formatINR,
  formatINRShort,
  formatMonthLabel,
  formatMonthShort,
  getPreviousMonthKey,
  getTodayISO,
} from '../utils/format';

export interface HomePageProps {
  transactions: Transaction[];
  categories: CategoryDef[];
  investments: InvestmentHolding[];
  selectedMonth: string; // 'ALL' or 'YYYY-MM'
  availableMonths: string[];
  onChangeMonth: (month: string) => void;
  onGoToAddSpending: () => void;
}

interface TrendDatum {
  monthKey: string;
  label: string;
  received: number;
  spent: number;
}

interface TooltipEntry {
  dataKey?: string | number;
  name?: string;
  value?: number;
  color?: string;
}

function ChartTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="card-flat px-3.5 py-2.5 text-xs shadow-[0_6px_18px_-6px_rgba(20,35,28,0.12)]">
      <p className="mb-1.5 font-semibold text-fg">{label}</p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={String(entry.dataKey ?? entry.name)}
            className="flex items-center justify-between gap-4"
          >
            <span className="flex items-center gap-1.5 text-fg-muted">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span className="tabular-nums font-semibold text-fg">
              {formatINR(Number(entry.value ?? 0), { noDecimals: true })}
            </span>
          </div>
        ))}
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
  onGoToAddSpending,
}: HomePageProps) {
  const currentMonth = getTodayISO().slice(0, 7);

  const monthOptions = useMemo(() => {
    const set = new Set<string>(availableMonths);
    if (selectedMonth !== 'ALL' && /^\d{4}-\d{2}$/.test(selectedMonth)) {
      set.add(selectedMonth);
    }
    if (set.size === 0) {
      set.add(currentMonth);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availableMonths, currentMonth, selectedMonth]);

  const excludedCategories = useMemo(
    () =>
      new Set(
        categories.filter((c) => c.excludeFromSpend).map((c) => c.name)
      ),
    [categories]
  );

  // Aggregate Received (CR) and Spent (DR) by month, selected period, and all-time category totals
  const {
    receivedByMonth,
    spentByMonth,
    totalReceived,
    totalSpent,
    selectedCategoryTotals,
    allTimeCategoryTotals,
    allTimeTotalSpent,
    hasSelectedMonthData,
  } = useMemo(() => {
    const recMonth = new Map<string, number>();
    const spMonth = new Map<string, number>();
    const selCatMap = new Map<string, number>();
    const allCatMap = new Map<string, number>();
    let recTotal = 0;
    let spTotal = 0;
    let allSpent = 0;
    let hasSelData = false;

    for (const tx of transactions) {
      const isSelected =
        selectedMonth === 'ALL' || tx.monthKey === selectedMonth;

      if (tx.type === 'CR') {
        if (/^\d{4}-\d{2}$/.test(tx.monthKey)) {
          recMonth.set(
            tx.monthKey,
            (recMonth.get(tx.monthKey) ?? 0) + tx.amount
          );
        }
        if (isSelected) {
          recTotal += tx.amount;
          hasSelData = true;
        }
        continue;
      }

      if (excludedCategories.has(tx.category)) continue;

      if (/^\d{4}-\d{2}$/.test(tx.monthKey)) {
        spMonth.set(tx.monthKey, (spMonth.get(tx.monthKey) ?? 0) + tx.amount);
      }
      allSpent += tx.amount;
      allCatMap.set(tx.category, (allCatMap.get(tx.category) ?? 0) + tx.amount);

      if (isSelected) {
        spTotal += tx.amount;
        hasSelData = true;
        selCatMap.set(
          tx.category,
          (selCatMap.get(tx.category) ?? 0) + tx.amount
        );
      }
    }

    const sortedSelected = Array.from(selCatMap.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);

    const sortedAllTime = Array.from(allCatMap.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);

    return {
      receivedByMonth: recMonth,
      spentByMonth: spMonth,
      totalReceived: recTotal,
      totalSpent: spTotal,
      selectedCategoryTotals: sortedSelected,
      allTimeCategoryTotals: sortedAllTime,
      allTimeTotalSpent: allSpent,
      hasSelectedMonthData: hasSelData,
    };
  }, [transactions, excludedCategories, selectedMonth]);

  // Total invested (portfolio total, or additions in selected month if dated? Keep card clear: Total invested for all-time / period)
  const { totalInvested, investedByMonth } = useMemo(() => {
    let total = 0;
    const byMonth = new Map<string, number>();

    for (const inv of investments) {
      total += inv.amount;
      const contribs = inv.contributions ?? [];
      let contribSum = 0;
      for (const c of contribs) {
        contribSum += c.amount;
        const mk = c.date?.slice(0, 7);
        if (mk && /^\d{4}-\d{2}$/.test(mk)) {
          byMonth.set(mk, (byMonth.get(mk) ?? 0) + c.amount);
        }
      }
      const base = Math.max(0, inv.amount - contribSum);
      const baseMk = (inv.date ?? inv.createdAt?.slice(0, 10) ?? '').slice(0, 7);
      if (base > 0 && /^\d{4}-\d{2}$/.test(baseMk)) {
        byMonth.set(baseMk, (byMonth.get(baseMk) ?? 0) + base);
      }
    }

    return { totalInvested: total, investedByMonth: byMonth };
  }, [investments]);

  const periodInvested =
    selectedMonth === 'ALL'
      ? totalInvested
      : (investedByMonth.get(selectedMonth) ?? 0);

  // Chart 2: Received and spent, last 6 months ending at selectedMonth (or latest month with data if ALL)
  const latestDataMonth = monthOptions[0] ?? currentMonth;
  const endMonthFor6M =
    selectedMonth === 'ALL' ? latestDataMonth : selectedMonth;

  const trendData: TrendDatum[] = useMemo(() => {
    return Array.from({ length: 6 }, (_, idx) => {
      const mk = getPreviousMonthKey(endMonthFor6M, 5 - idx);
      return {
        monthKey: mk,
        label: formatMonthShort(mk),
        received: receivedByMonth.get(mk) ?? 0,
        spent: spentByMonth.get(mk) ?? 0,
      };
    });
  }, [endMonthFor6M, receivedByMonth, spentByMonth]);

  const hasAny6MData = trendData.some(
    (d) => d.received > 0 || d.spent > 0
  );

  const maxSelectedCat = selectedCategoryTotals[0]?.amount ?? 0;
  const maxAllTimeCat = allTimeCategoryTotals[0]?.amount ?? 0;

  return (
    <div className="space-y-6">
      {/* Header + Month Selector */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">Home</h1>
          <div className="page-title-bar" />
        </div>

        <select
          aria-label="Select month"
          value={selectedMonth}
          onChange={(e) => onChangeMonth(e.target.value)}
          className="input-flat px-3 text-base"
        >
          {monthOptions.map((m) => (
            <option key={m} value={m}>
              {formatMonthLabel(m)}
            </option>
          ))}
          <option value="ALL">All time</option>
        </select>
      </div>

      {/* Top 3 KPI Cards: Received, Spent, Invested */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="card-flat p-5 sm:p-6">
          <p className="text-sm font-medium text-fg-muted">Received</p>
          <p className="main-total mt-2 text-[#3B6FB6]">
            {formatINR(totalReceived, { noDecimals: true })}
          </p>
        </div>

        <div className="card-flat p-5 sm:p-6">
          <p className="text-sm font-medium text-fg-muted">Spent</p>
          <p className="main-total mt-2 text-primary">
            {formatINR(totalSpent, { noDecimals: true })}
          </p>
        </div>

        <div className="card-flat p-5 sm:p-6">
          <p className="text-sm font-medium text-fg-muted">
            {selectedMonth === 'ALL' ? 'Invested (all time)' : 'Invested (this month)'}
          </p>
          <p className="main-total mt-2 text-invest">
            {formatINR(periodInvested, { noDecimals: true })}
          </p>
        </div>
      </div>

      {/* Empty state if no transactions at all */}
      {transactions.length === 0 ? (
        <div className="card-flat p-8 sm:p-10 text-center space-y-4">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
            <Wallet className="h-6 w-6" />
          </div>
          <p className="text-base text-fg-muted">
            No spending or received amounts recorded yet.
          </p>
          <button
            type="button"
            onClick={onGoToAddSpending}
            className="btn-primary px-6"
          >
            Monthly entry
          </button>
        </div>
      ) : (
        <>
          {/* Chart 2 (Full Width): Received and spent, last 6 months */}
          <div className="card-flat p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-semibold text-fg">
              Received and spent, last 6 months
            </h2>

            {!hasAny6MData ? (
              <p className="py-6 text-sm text-fg-muted">
                No received or spent amounts in this 6-month window.
              </p>
            ) : (
              <div className="h-64 sm:h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={trendData}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      stroke="#DCE2DE"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#52615A', fontSize: 12 }}
                      axisLine={{ stroke: '#DCE2DE' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#52615A', fontSize: 12 }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => formatINRShort(Number(v))}
                      width={56}
                    />
                    <Tooltip
                      content={<ChartTooltip />}
                      cursor={{ fill: 'rgba(15, 92, 69, 0.06)' }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: '12px', color: '#52615A' }}
                    />
                    <Bar
                      dataKey="received"
                      name="Received"
                      fill="#3B6FB6"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="spent"
                      name="Spent"
                      fill="#0F5C45"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Charts 1 and 3 side-by-side on desktop, stacked on mobile */}
          <div
            className={`grid grid-cols-1 gap-4 ${
              selectedMonth !== 'ALL' ? 'lg:grid-cols-2' : ''
            }`}
          >
            {/* Chart 1: Spending by category (hidden when All time is selected) */}
            {selectedMonth !== 'ALL' && (
              <div className="card-flat p-5 sm:p-6 space-y-4">
                <h2 className="text-lg font-semibold text-fg">
                  Spending by category
                </h2>

                {!hasSelectedMonthData || selectedCategoryTotals.length === 0 ? (
                  <div className="space-y-3 py-4">
                    <p className="text-sm text-fg-muted">
                      No spending recorded for {formatMonthLabel(selectedMonth)}.
                    </p>
                    <button
                      type="button"
                      onClick={onGoToAddSpending}
                      className="btn-primary px-4 text-sm"
                    >
                      Monthly entry
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3.5">
                    {selectedCategoryTotals.map((cat) => {
                      const pct =
                        totalSpent > 0
                          ? Math.round((cat.amount / totalSpent) * 100)
                          : 0;
                      const widthPct =
                        maxSelectedCat > 0
                          ? Math.max(2, (cat.amount / maxSelectedCat) * 100)
                          : 0;
                      return (
                        <div key={cat.name} className="space-y-1.5">
                          <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="font-medium text-fg truncate">
                              {cat.name}
                            </span>
                            <span className="tabular-nums text-fg-muted shrink-0">
                              <span className="font-semibold text-fg">
                                {formatINR(cat.amount, { noDecimals: true })}
                              </span>{' '}
                              ({pct}%)
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-bg overflow-hidden">
                            <div
                              className="bar-grow h-full rounded-full bg-primary"
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Chart 3: All-time spending by category (independent of month selector) */}
            <div className="card-flat p-5 sm:p-6 space-y-4">
              <h2 className="text-lg font-semibold text-fg">
                All-time spending by category
              </h2>

              {allTimeCategoryTotals.length === 0 ? (
                <p className="py-4 text-sm text-fg-muted">
                  No spending recorded yet.
                </p>
              ) : (
                <div className="space-y-3.5">
                  {allTimeCategoryTotals.map((cat) => {
                    const pct =
                      allTimeTotalSpent > 0
                        ? Math.round((cat.amount / allTimeTotalSpent) * 100)
                        : 0;
                    const widthPct =
                      maxAllTimeCat > 0
                        ? Math.max(2, (cat.amount / maxAllTimeCat) * 100)
                        : 0;
                    return (
                      <div key={cat.name} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className="font-medium text-fg truncate">
                            {cat.name}
                          </span>
                          <span className="tabular-nums text-fg-muted shrink-0">
                            <span className="font-semibold text-fg">
                              {formatINR(cat.amount, { noDecimals: true })}
                            </span>{' '}
                            ({pct}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-bg overflow-hidden">
                          <div
                            className="bar-grow h-full rounded-full bg-primary"
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
