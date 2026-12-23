import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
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
import { buildDemoInvestments, buildDemoTransactions } from '../utils/demoData';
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
  onLoadSampleData?: () => void;
}

interface TrendDatum {
  monthKey: string;
  label: string;
  spent: number;
  invested: number;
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
    <div className="card-flat px-3.5 py-2.5 text-xs">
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
  onLoadSampleData,
}: HomePageProps) {
  const currentMonth = getTodayISO().slice(0, 7);
  const isSamplePreview = transactions.length === 0;

  const effectiveTransactions = useMemo(
    () => (isSamplePreview ? buildDemoTransactions() : transactions),
    [isSamplePreview, transactions]
  );

  const effectiveInvestments = useMemo(
    () =>
      isSamplePreview && investments.length === 0
        ? buildDemoInvestments()
        : investments,
    [isSamplePreview, investments]
  );

  const activeMonth =
    isSamplePreview && selectedMonth === 'ALL' ? currentMonth : selectedMonth;

  const monthOptions = useMemo(() => {
    const set = new Set<string>(availableMonths);
    if (isSamplePreview) {
      for (const tx of effectiveTransactions) {
        if (/^\d{4}-\d{2}$/.test(tx.monthKey)) set.add(tx.monthKey);
      }
    }
    set.add(currentMonth);
    if (activeMonth !== 'ALL' && /^\d{4}-\d{2}$/.test(activeMonth)) {
      set.add(activeMonth);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [availableMonths, isSamplePreview, effectiveTransactions, currentMonth, activeMonth]);

  const excludedCategories = useMemo(
    () =>
      new Set(
        categories.filter((c) => c.excludeFromSpend).map((c) => c.name)
      ),
    [categories]
  );

  // Sum DR spending transactions (excluding excludeFromSpend categories) by month
  const { spentByMonth, monthSpendingTxs, totalSpent, categoryTotals } =
    useMemo(() => {
      const byMonth = new Map<string, number>();
      const catMap = new Map<string, number>();
      const matchingTxs: Transaction[] = [];
      let spent = 0;

      for (const tx of effectiveTransactions) {
        if (tx.type !== 'DR') continue;
        if (excludedCategories.has(tx.category)) continue;

        if (/^\d{4}-\d{2}$/.test(tx.monthKey)) {
          byMonth.set(tx.monthKey, (byMonth.get(tx.monthKey) ?? 0) + tx.amount);
        }

        if (activeMonth === 'ALL' || tx.monthKey === activeMonth) {
          matchingTxs.push(tx);
          spent += tx.amount;
          catMap.set(tx.category, (catMap.get(tx.category) ?? 0) + tx.amount);
        }
      }

      const sortedCats = Array.from(catMap.entries())
        .map(([name, amount]) => ({ name, amount }))
        .sort((a, b) => b.amount - a.amount);

      return {
        spentByMonth: byMonth,
        monthSpendingTxs: matchingTxs,
        totalSpent: spent,
        categoryTotals: sortedCats,
      };
    }, [effectiveTransactions, excludedCategories, activeMonth]);

  // Previous month spending comparison
  const spentComparisonText = useMemo(() => {
    if (activeMonth === 'ALL') {
      return 'Across all months';
    }
    const prevMonth = getPreviousMonthKey(activeMonth, 1);
    const hasPrevData = effectiveTransactions.some(
      (tx) =>
        tx.monthKey === prevMonth &&
        tx.type === 'DR' &&
        !excludedCategories.has(tx.category)
    );
    if (!hasPrevData) {
      return 'No data last month';
    }
    const prevSpent = spentByMonth.get(prevMonth) ?? 0;
    const diff = totalSpent - prevSpent;
    if (diff === 0) {
      return 'Same as last month';
    }
    return `${formatINR(diff, { showSign: true, noDecimals: true })} vs last month`;
  }, [activeMonth, effectiveTransactions, excludedCategories, spentByMonth, totalSpent]);

  // Total invested + monthly additions from contributions and base date without double-counting
  const { totalInvested, investedByMonth } = useMemo(() => {
    let total = 0;
    const byMonth = new Map<string, number>();

    for (const inv of effectiveInvestments) {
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
  }, [effectiveInvestments]);

  const investedComparisonText = useMemo(() => {
    if (activeMonth === 'ALL') {
      return `${effectiveInvestments.length} ${effectiveInvestments.length === 1 ? 'holding' : 'holdings'}`;
    }
    const prevMonth = getPreviousMonthKey(activeMonth, 1);
    const thisMonthInv = investedByMonth.get(activeMonth) ?? 0;
    const prevMonthInv = investedByMonth.get(prevMonth) ?? 0;

    if (thisMonthInv === 0 && prevMonthInv === 0) {
      return 'No additions this month';
    }
    if (prevMonthInv === 0) {
      return `${formatINR(thisMonthInv, { showSign: true, noDecimals: true })} this month`;
    }
    const diff = thisMonthInv - prevMonthInv;
    if (thisMonthInv === 0) {
      return `${formatINR(0, { noDecimals: true })} this month (${formatINR(diff, { showSign: true, noDecimals: true })} vs last month)`;
    }
    const diffLabel =
      diff === 0
        ? 'same as last month'
        : `${formatINR(diff, { showSign: true, noDecimals: true })} vs last month`;
    return `${formatINR(thisMonthInv, { showSign: true, noDecimals: true })} this month (${diffLabel})`;
  }, [activeMonth, effectiveInvestments.length, investedByMonth]);

  // 6-month chart data ending at selectedMonth (or currentMonth when ALL)
  const sixMonthData: TrendDatum[] = useMemo(() => {
    const anchor =
      selectedMonth !== 'ALL' && /^\d{4}-\d{2}$/.test(selectedMonth)
        ? selectedMonth
        : currentMonth;

    const rows: TrendDatum[] = [];
    for (let offset = 5; offset >= 0; offset--) {
      const mk = getPreviousMonthKey(anchor, offset);
      rows.push({
        monthKey: mk,
        label: formatMonthShort(mk),
        spent: spentByMonth.get(mk) ?? 0,
        invested: investedByMonth.get(mk) ?? 0,
      });
    }
    return rows;
  }, [selectedMonth, currentMonth, spentByMonth, investedByMonth]);

  const isEmptyMonth = monthSpendingTxs.length === 0 || totalSpent === 0;
  const maxCategoryAmount = categoryTotals[0]?.amount ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">Home</h1>
          <div className="page-title-bar" />
        </div>

        <select
          aria-label="Select month"
          value={activeMonth}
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

      {isSamplePreview && (
        <div className="card-flat flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <p className="text-sm text-fg-muted">
            Showing 6-month sample data so you can preview the charts.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {onLoadSampleData && (
              <button
                type="button"
                onClick={onLoadSampleData}
                className="btn-secondary px-4 text-sm"
              >
                Save sample data
              </button>
            )}
            <button
              type="button"
              onClick={onGoToAddSpending}
              className="btn-primary px-4 text-sm"
            >
              Add spending
            </button>
          </div>
        </div>
      )}

      {/* Empty month state */}
      {isEmptyMonth ? (
        <div className="card-flat p-8 sm:p-10 text-center space-y-4">
          <p className="text-base text-fg-muted">
            {activeMonth === 'ALL'
              ? 'No spending recorded yet.'
              : `No spending recorded for ${formatMonthLabel(activeMonth)} yet.`}
          </p>
          <button
            type="button"
            onClick={onGoToAddSpending}
            className="btn-primary px-6"
          >
            Add spending
          </button>
        </div>
      ) : (
        <>
          {/* 2 KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="card-flat p-5 sm:p-6">
              <p className="text-sm font-medium text-fg-muted">Total spent</p>
              <p className="main-total text-primary mt-2">
                {formatINR(totalSpent, { noDecimals: true })}
              </p>
              <p className="text-sm text-fg-muted mt-2 tabular-nums">
                {spentComparisonText}
              </p>
            </div>

            <div className="card-flat p-5 sm:p-6">
              <p className="text-sm font-medium text-fg-muted">Total invested</p>
              <p className="main-total text-invest mt-2">
                {formatINR(totalInvested, { noDecimals: true })}
              </p>
              <p className="text-sm text-fg-muted mt-2 tabular-nums">
                {investedComparisonText}
              </p>
            </div>
          </div>

          {/* Category bars */}
          <div className="card-flat p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-semibold text-fg">
              Spending by category
            </h2>

            <div className="space-y-3.5">
              {categoryTotals.map((cat) => {
                const widthPct =
                  maxCategoryAmount > 0
                    ? Math.max(2, (cat.amount / maxCategoryAmount) * 100)
                    : 0;
                return (
                  <div key={cat.name} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-medium text-fg truncate">
                        {cat.name}
                      </span>
                      <span className="tabular-nums font-semibold text-fg shrink-0">
                        {formatINR(cat.amount, { noDecimals: true })}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-bg overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary bar-grow"
                        style={{ width: `${widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 6-month chart */}
          <div className="card-flat p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-semibold text-fg">Last 6 months</h2>
              <div className="flex items-center gap-4 text-xs font-medium text-fg-muted">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
                  Spent
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-sm bg-invest" />
                  Invested
                </span>
              </div>
            </div>

            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sixMonthData}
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
                    tickFormatter={(v) => formatINRShort(Number(v))}
                    tick={{ fill: '#52615A', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    width={56}
                  />
                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{ fill: '#F4F6F4' }}
                  />
                  <Bar
                    dataKey="spent"
                    name="Spent"
                    fill="#0F5C45"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={32}
                  />
                  <Bar
                    dataKey="invested"
                    name="Invested"
                    fill="#8A5A00"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={32}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
