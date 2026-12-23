import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  ChevronDown,
  Layers,
  PieChart,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useMemo, useRef } from 'react';
import { CountUpNumber } from '../components/ui/CountUpNumber';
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
  InvestmentKind,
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

const INVESTMENT_TYPE_META: Array<{
  kind: 'stock' | 'mutual_fund';
  label: string;
  barOpacityClass: string;
}> = [
  { kind: 'stock', label: 'Stocks', barOpacityClass: 'opacity-100' },
  { kind: 'mutual_fund', label: 'Mutual funds', barOpacityClass: 'opacity-75' },
];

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
  const monthSelectRef = useRef<HTMLSelectElement>(null);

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

  const {
    receivedByMonth,
    spentByMonth,
    totalReceived,
    totalSpent,
    selectedCategoryTotals,
    allTimeCategoryTotals,
    allTimeTotalSpent,
  } = useMemo(() => {
    const recMonth = new Map<string, number>();
    const spMonth = new Map<string, number>();
    const selCatMap = new Map<string, number>();
    const allCatMap = new Map<string, number>();
    let recTotal = 0;
    let spTotal = 0;
    let allSpent = 0;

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
    };
  }, [transactions, excludedCategories, selectedMonth]);

  const { totalInvested, investedByMonth, investedByType } = useMemo(() => {
    let total = 0;
    const byMonth = new Map<string, number>();
    const byType: Record<InvestmentKind, number> = {
      stock: 0,
      mutual_fund: 0,
      lic: 0,
    };

    for (const inv of investments) {
      if (inv.kind !== 'stock' && inv.kind !== 'mutual_fund') continue;
      total += inv.amount;
      byType[inv.kind] = (byType[inv.kind] ?? 0) + inv.amount;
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

    return {
      totalInvested: total,
      investedByMonth: byMonth,
      investedByType: byType,
    };
  }, [investments]);

  const periodInvested =
    selectedMonth === 'ALL'
      ? totalInvested
      : (investedByMonth.get(selectedMonth) ?? 0);

  const balance = totalReceived - totalSpent;
  const isOverspent = balance < 0;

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
      {/* Header + Month Selector + One Monthly entry button */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">Home</h1>
          <div className="page-title-bar" />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <select
              ref={monthSelectRef}
              aria-label="Select month"
              value={selectedMonth}
              onChange={(e) => onChangeMonth(e.target.value)}
              className="min-h-[44px] appearance-none rounded-lg border border-border bg-surface pl-3.5 pr-9 text-sm font-medium text-fg transition-colors duration-150 hover:border-input-border focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {formatMonthLabel(m)}
                </option>
              ))}
              <option value="ALL">All time</option>
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-muted"
            />
          </div>

          <button
            type="button"
            onClick={onGoToAddSpending}
            className="btn-primary inline-flex items-center gap-2 px-4 text-sm"
          >
            <Wallet className="h-4 w-4" />
            Monthly entry
          </button>
        </div>
      </div>

      {/* Row 1: Four equal cards: Received, Spent, Balance, Invested */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="card-flat p-4 sm:p-5 lg:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-fg-muted">Received</p>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#3B6FB6]/10 text-[#3B6FB6]">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-[21px] sm:text-2xl lg:text-[36px] xl:text-[40px] font-bold leading-tight text-[#3B6FB6]">
            <CountUpNumber value={totalReceived} durationMs={600} />
          </p>
          <p className="mt-1.5 text-xs text-fg-muted">
            {selectedMonth === 'ALL' ? 'All-time inflows' : 'This month'}
          </p>
        </div>

        <div className="card-flat p-4 sm:p-5 lg:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-fg-muted">Spent</p>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-fg/8 text-fg">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-[21px] sm:text-2xl lg:text-[36px] xl:text-[40px] font-bold leading-tight text-fg">
            <CountUpNumber value={totalSpent} durationMs={600} />
          </p>
          <p className="mt-1.5 text-xs text-fg-muted">
            {selectedMonth === 'ALL' ? 'All-time outflows' : 'This month'}
          </p>
        </div>

        <div className="card-flat p-4 sm:p-5 lg:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-fg-muted">
              {isOverspent ? 'Overspent' : 'Balance'}
            </p>
            <span
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                isOverspent
                  ? 'bg-error/10 text-error'
                  : 'bg-primary/10 text-primary'
              }`}
            >
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p
            className={`mt-2 text-[21px] sm:text-2xl lg:text-[36px] xl:text-[40px] font-bold leading-tight ${
              isOverspent ? 'text-error' : 'text-primary'
            }`}
          >
            <CountUpNumber value={Math.abs(balance)} durationMs={600} />
          </p>
          <p className="mt-1.5 text-xs text-fg-muted">
            {isOverspent ? 'Above received' : 'Net saved'}
          </p>
        </div>

        <div className="card-flat p-4 sm:p-5 lg:p-6">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-medium text-fg-muted">Invested</p>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-invest/10 text-invest">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-[21px] sm:text-2xl lg:text-[36px] xl:text-[40px] font-bold leading-tight text-invest">
            <CountUpNumber value={periodInvested} durationMs={600} />
          </p>
          <p className="mt-1.5 text-xs text-fg-muted">
            {selectedMonth === 'ALL' ? 'All-time total' : 'Added this month'}
          </p>
        </div>
      </div>

      {/* Row 2: Chart 2 (~65%) + Spending by category (~35%) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="card-flat flex flex-col p-5 sm:p-6 lg:col-span-8">
          <h2 className="text-lg font-semibold text-fg">
            Received and spent, last 6 months
          </h2>

          {!hasAny6MData ? (
            <div className="flex min-h-[220px] flex-1 flex-col items-center justify-center gap-2.5 py-5 text-center">
              <BarChart3 className="h-9 w-9 text-fg-muted/35" />
              <p className="max-w-[260px] text-sm text-fg-muted">
                No received or spent amounts in this 6-month window.
              </p>
              <button
                type="button"
                onClick={onGoToAddSpending}
                className="text-sm font-semibold text-primary hover:underline cursor-pointer"
              >
                Log your first entry →
              </button>
            </div>
          ) : (
            <div className="mt-4 min-h-[320px] h-[340px] w-full">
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

        <div className="card-flat flex flex-col p-5 sm:p-6 lg:col-span-4">
          <h2 className="text-lg font-semibold text-fg">
            Spending by category
          </h2>

          {selectedMonth === 'ALL' ? (
            <div className="flex min-h-[220px] flex-1 flex-col items-center justify-center gap-2.5 py-5 text-center">
              <PieChart className="h-9 w-9 text-fg-muted/35" />
              <p className="max-w-[240px] text-sm text-fg-muted">
                {transactions.length > 0
                  ? 'Pick a month above to see monthly spending by category.'
                  : 'Log an entry or pick a month above to see monthly spending by category.'}
              </p>
              {transactions.length > 0 && (
                <button
                  type="button"
                  onClick={() => monthSelectRef.current?.focus()}
                  className="text-sm font-semibold text-primary hover:underline cursor-pointer"
                >
                  Select a month ↑
                </button>
              )}
            </div>
          ) : selectedCategoryTotals.length === 0 ? (
            <div className="flex min-h-[220px] flex-1 flex-col items-center justify-center gap-2.5 py-5 text-center">
              <PieChart className="h-9 w-9 text-fg-muted/35" />
              <p className="max-w-[240px] text-sm text-fg-muted">
                No spending recorded for {formatMonthLabel(selectedMonth)}.
              </p>
              <button
                type="button"
                onClick={onGoToAddSpending}
                className="text-sm font-semibold text-primary hover:underline cursor-pointer"
              >
                Log an entry →
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-3.5">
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
      </div>

      {/* Row 3: All-time spending by category (~65%) + Investments by type (~35%) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="card-flat flex flex-col p-5 sm:p-6 lg:col-span-8">
          <h2 className="text-lg font-semibold text-fg">
            All-time spending by category
          </h2>

          {allTimeCategoryTotals.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2.5 py-10 text-center">
              <Layers className="h-9 w-9 text-fg-muted/35" />
              <p className="max-w-[260px] text-sm text-fg-muted">
                No spending recorded yet.
              </p>
              <button
                type="button"
                onClick={onGoToAddSpending}
                className="text-sm font-semibold text-primary hover:underline cursor-pointer"
              >
                Log your first entry →
              </button>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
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

        <div className="card-flat flex flex-col p-5 sm:p-6 lg:col-span-4">
          <h2 className="text-lg font-semibold text-fg">
            Investments by type
          </h2>

          {totalInvested <= 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2.5 py-10 text-center">
              <TrendingUp className="h-9 w-9 text-fg-muted/35" />
              <p className="max-w-[260px] text-sm text-fg-muted">
                No investments recorded yet.
              </p>
              <button
                type="button"
                onClick={onGoToAddSpending}
                className="text-sm font-semibold text-primary hover:underline cursor-pointer"
              >
                Log your first entry →
              </button>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {INVESTMENT_TYPE_META.map((row) => {
                const amount = investedByType[row.kind];
                const pct =
                  totalInvested > 0
                    ? Math.round((amount / totalInvested) * 100)
                    : 0;
                const widthPct =
                  totalInvested > 0 ? (amount / totalInvested) * 100 : 0;

                return (
                  <div key={row.kind} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-fg">{row.label}</span>
                      <span className="tabular-nums text-fg-muted">
                        <span className="font-semibold text-fg">
                          {formatINR(amount, { noDecimals: true })}
                        </span>{' '}
                        ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-bg">
                      <div
                        className={`bar-grow h-full rounded-full bg-invest ${row.barOpacityClass}`}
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
    </div>
  );
}
