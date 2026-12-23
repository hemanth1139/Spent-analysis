import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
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
import { AnimatedNumber } from '../components/ui/AnimatedNumber';
import {
  CategoryIconTile,
  getCategoryBarClass,
} from '../components/ui/CategoryIconTile';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import { CASHBACK_CATEGORY, INCOME_CATEGORY } from '../data/defaults';
import type {
  CategoryDef,
  InvestmentHolding,
  PageId,
  Transaction,
} from '../types';
import {
  formatDateDisplay,
  formatINR,
  formatINRShort,
  formatMonthLabel,
  formatMonthShort,
  getDaysInMonth,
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
  monthlyBudget?: number;
  onNavigate?: (page: PageId) => void;
  onOpenMonthlyEntry: () => void;
  onOpenInvestments: () => void;
}

const WEALTH_SPEND_CATEGORIES = new Set(['Investments', 'Insurance']);

function readCssVar(name: string): string {
  if (typeof window === 'undefined') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

interface TrendDatum {
  monthKey: string;
  label: string;
  spent: number;
  invested: number;
}

interface GenericTooltipEntry {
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
  payload?: GenericTooltipEntry[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="fx-card rounded-xl px-3.5 py-2.5 text-xs shadow-lg">
      <p className="mb-1.5 font-semibold text-fg">{label}</p>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div
            key={String(entry.dataKey ?? entry.name)}
            className="flex items-center justify-between gap-4"
          >
            <span className="flex items-center gap-1.5 text-fg-muted">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color }}
              />
              {entry.name}
            </span>
            <span
              data-amount=""
              className="privacy-amount tabular-nums font-semibold text-fg"
            >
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
  isDark,
  includeWealthInSpent,
  onToggleWealthInSpent,
  monthlyBudget,
  onNavigate,
  onOpenMonthlyEntry,
  onOpenInvestments,
}: HomePageProps) {
  const chartColors = useMemo(
    () => ({
      spent: readCssVar('--expense'),
      invested: readCssVar('--stocks'),
      axisTick: readCssVar('--fg-muted'),
      grid: readCssVar('--border'),
    }),
    // Recompute CSS variables whenever theme changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isDark]
  );

  // Cycle order: oldest -> newest -> 'ALL'
  const monthCycle = useMemo(() => {
    const asc = [...availableMonths].sort((a, b) => a.localeCompare(b));
    return [...asc, 'ALL'];
  }, [availableMonths]);

  const handleStepMonth = (dir: -1 | 1) => {
    if (monthCycle.length <= 1) return;
    const idx = monthCycle.indexOf(selectedMonth);
    const currentIdx = idx === -1 ? monthCycle.length - 1 : idx;
    const nextIdx = (currentIdx + dir + monthCycle.length) % monthCycle.length;
    onChangeMonth(monthCycle[nextIdx]);
  };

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

  // Dashboard metrics for the selected scope (month or All Time)
  const { totalIncome, totalExpenses, cashback, availableBalance } = useMemo(() => {
    let income = 0;
    let expenses = 0;
    let cb = 0;
    for (const tx of monthTxs) {
      if (countsAsSpend(tx)) {
        expenses += tx.amount;
      } else if (tx.type === 'CR' || tx.category === INCOME_CATEGORY) {
        income += tx.amount;
        if (tx.category === CASHBACK_CATEGORY) cb += tx.amount;
      }
    }
    return {
      totalIncome: income,
      totalExpenses: expenses,
      cashback: cb,
      availableBalance: income - expenses,
    };
  }, [monthTxs, countsAsSpend]);

  // Ranked horizontal category breakdown (highest -> lowest)
  const categoryBreakdown = useMemo(() => {
    const totals = new Map<string, number>();
    let totalSpent = 0;
    for (const tx of monthTxs) {
      if (!countsAsSpend(tx)) continue;
      totals.set(tx.category, (totals.get(tx.category) ?? 0) + tx.amount);
      totalSpent += tx.amount;
    }

    const sorted = Array.from(totals.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);

    const maxVal = sorted[0]?.value ?? 0;

    return sorted.map((item) => ({
      name: item.name,
      value: item.value,
      pct: totalSpent > 0 ? Math.round((item.value / totalSpent) * 100) : 0,
      barWidthPct: maxVal > 0 ? Math.max(4, Math.round((item.value / maxVal) * 100)) : 0,
      barClass: getCategoryBarClass(item.name),
    }));
  }, [monthTxs, countsAsSpend]);

  // 6-Month Trend: Spent vs Invested across last 6 months
  const sixMonthTrend = useMemo<TrendDatum[]>(() => {
    const spentMap = new Map<string, number>();
    const wealthTxMap = new Map<string, number>();

    for (const tx of transactions) {
      if (!/^\d{4}-\d{2}$/.test(tx.monthKey)) continue;
      if (countsAsSpend(tx)) {
        spentMap.set(tx.monthKey, (spentMap.get(tx.monthKey) ?? 0) + tx.amount);
      }
      if (tx.type === 'DR' && WEALTH_SPEND_CATEGORIES.has(tx.category)) {
        wealthTxMap.set(
          tx.monthKey,
          (wealthTxMap.get(tx.monthKey) ?? 0) + tx.amount
        );
      }
    }

    const holdingMap = new Map<string, number>();
    for (const h of investments) {
      const contribs = h.contributions ?? [];
      let contribSum = 0;
      for (const c of contribs) {
        contribSum += c.amount;
        const mk = c.date?.slice(0, 7);
        if (mk && /^\d{4}-\d{2}$/.test(mk)) {
          holdingMap.set(mk, (holdingMap.get(mk) ?? 0) + c.amount);
        }
      }
      const base = Math.max(0, h.amount - contribSum);
      const baseMk = (h.date ?? h.createdAt?.slice(0, 10) ?? '').slice(0, 7);
      if (base > 0 && /^\d{4}-\d{2}$/.test(baseMk)) {
        holdingMap.set(baseMk, (holdingMap.get(baseMk) ?? 0) + base);
      }
    }

    const allMonths = new Set<string>([
      ...spentMap.keys(),
      ...wealthTxMap.keys(),
      ...holdingMap.keys(),
    ]);

    return Array.from(allMonths)
      .sort((a, b) => a.localeCompare(b))
      .slice(-6)
      .map((mk) => ({
        monthKey: mk,
        label: formatMonthShort(mk),
        spent: Math.round(spentMap.get(mk) ?? 0),
        invested: Math.round(
          Math.max(holdingMap.get(mk) ?? 0, wealthTxMap.get(mk) ?? 0)
        ),
      }));
  }, [transactions, investments, countsAsSpend]);

  const { totalInvested, licTotal } = useMemo(() => {
    let inv = 0;
    let lic = 0;
    for (const item of investments) {
      if (item.kind === 'lic') lic += item.amount;
      else inv += item.amount;
    }
    return { totalInvested: inv, licTotal: lic };
  }, [investments]);

  // Recent 5 transactions (newest first)
  const recentActivity = useMemo(() => {
    return [...transactions]
      .sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        if (d !== 0) return d;
        return b.createdAt.localeCompare(a.createdAt);
      })
      .slice(0, 5);
  }, [transactions]);

  if (transactions.length === 0) {
    return (
      <div className="mx-auto max-w-lg py-12 sm:py-20">
        <SpotlightCard className="fx-enter px-6 py-12 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-border bg-surface-elevated text-fg">
            <CalendarPlus className="h-6 w-6" />
          </div>
          <h2 className="fx-heading mt-4 text-lg font-semibold text-fg">
            No monthly entries yet
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-fg-muted">
            Add your spending totals for this month to see your breakdown and trends.
          </p>
          <div className="mt-6">
            <button
              type="button"
              onClick={onOpenMonthlyEntry}
              className="fx-btn-primary inline-flex min-h-[48px] items-center justify-center gap-2 px-6 py-2.5 text-sm"
            >
              <CalendarPlus className="h-4 w-4" />
              Add this month
            </button>
          </div>
        </SpotlightCard>
      </div>
    );
  }

  // Monthly budget calculations (only when viewing a specific month)
  const showBudgetBar =
    selectedMonth !== 'ALL' &&
    typeof monthlyBudget === 'number' &&
    monthlyBudget > 0;
  const budgetPct = showBudgetBar
    ? Math.min(100, Math.round((totalExpenses / monthlyBudget) * 100))
    : 0;
  const isOverBudget = showBudgetBar && totalExpenses > monthlyBudget;
  const pacePct =
    selectedMonth !== 'ALL' && /^\d{4}-\d{2}$/.test(selectedMonth)
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round((new Date().getDate() / getDaysInMonth(selectedMonth)) * 100)
          )
        )
      : 0;

  const spentVsIncomePct =
    totalIncome > 0 ? Math.round((totalExpenses / totalIncome) * 100) : null;

  return (
    <div className="mx-auto max-w-6xl space-y-4 sm:space-y-5">
      {/* Hero Balance / Month Snapshot Card */}
      <SpotlightCard
        variant="hero"
        className="fx-enter p-5 sm:p-7"
        style={{ animationDelay: '0ms' }}
      >
        <div className="relative z-10 flex flex-col gap-5">
          {/* Top row: Month Stepper + Include Invest/LIC switch */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 rounded-xl border border-hero-fg/20 bg-surface/15 p-1 backdrop-blur-md">
              <button
                type="button"
                onClick={() => handleStepMonth(-1)}
                disabled={monthCycle.length <= 1}
                aria-label="Previous month"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-hero-fg-muted transition-colors duration-150 hover:bg-surface/20 hover:text-hero-fg disabled:opacity-40 motion-reduce:transition-none"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="tabular-nums min-w-[132px] px-2 text-center text-sm font-semibold text-hero-fg">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={() => handleStepMonth(1)}
                disabled={monthCycle.length <= 1}
                aria-label="Next month"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-hero-fg-muted transition-colors duration-150 hover:bg-surface/20 hover:text-hero-fg disabled:opacity-40 motion-reduce:transition-none"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={includeWealthInSpent}
              aria-label="Include Investments & LIC in Spent"
              onClick={onToggleWealthInSpent}
              className="inline-flex items-center gap-2 rounded-xl border border-hero-fg/20 bg-surface/15 px-3 py-1.5 text-xs font-medium text-hero-fg-muted backdrop-blur-md transition-colors duration-150 hover:border-hero-fg/35 hover:text-hero-fg motion-reduce:transition-none"
            >
              <span>Include Invest/LIC</span>
              <span
                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors duration-150 ${
                  includeWealthInSpent ? 'bg-accent' : 'bg-hero-fg/25'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full transition-transform duration-150 ${
                    includeWealthInSpent
                      ? 'translate-x-3.5 bg-accent-fg'
                      : 'translate-x-0.5 bg-hero-fg'
                  }`}
                />
              </span>
            </button>
          </div>

          {/* Main Hero Balance + Quick Invested Pill */}
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium tracking-wide text-hero-fg-muted uppercase">
                {availableBalance >= 0 ? 'Net Balance / Savings' : 'Net Deficit'}
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                <AnimatedNumber
                  value={Math.abs(availableBalance)}
                  noDecimals
                  className="fx-hero-amount text-3xl font-extrabold text-hero-fg sm:text-4xl"
                />
                {availableBalance < 0 && (
                  <span className="rounded-full border border-hero-fg/25 bg-expense/25 px-2.5 py-0.5 text-xs font-semibold text-hero-fg">
                    deficit
                  </span>
                )}
              </div>

              <div className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-hero-fg/20 bg-surface/15 px-3 py-1 text-xs font-medium text-hero-fg-muted backdrop-blur-md">
                {spentVsIncomePct !== null ? (
                  <span className="tabular-nums">
                    {spentVsIncomePct}% spent vs income
                  </span>
                ) : (
                  <span>No income recorded</span>
                )}
              </div>
            </div>

            {/* Quick link button/pill to Total Invested */}
            <button
              type="button"
              onClick={onOpenInvestments}
              className="group inline-flex items-center justify-between gap-3 rounded-2xl border border-hero-fg/25 bg-surface/20 px-4 py-3 text-left backdrop-blur-md transition-all duration-150 hover:border-hero-fg/40 hover:bg-surface/30 active:scale-[0.98] motion-reduce:transition-none"
            >
              <div className="flex items-center gap-3">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hero-fg/20 bg-surface/25 text-hero-fg">
                  <TrendingUp className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[11px] font-medium text-hero-fg-muted">
                    Total Invested
                  </p>
                  <div className="flex flex-wrap items-baseline gap-1.5">
                    <AnimatedNumber
                      value={totalInvested}
                      noDecimals
                      className="text-sm font-bold text-hero-fg sm:text-base"
                    />
                    {licTotal > 0 && (
                      <span className="text-xs font-normal text-hero-fg-muted">
                        + <AnimatedNumber value={licTotal} noDecimals /> LIC
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-hero-fg-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-hero-fg" />
            </button>
          </div>
        </div>
      </SpotlightCard>

      {/* KPI Trio Cards */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
        <SpotlightCard
          interactive
          className="fx-enter p-4 sm:p-5"
          style={{ animationDelay: '40ms' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.06em] text-fg-muted uppercase">Income</p>
              <p className="mt-1.5">
                <AnimatedNumber
                  value={totalIncome}
                  noDecimals
                  className="fx-hero-amount text-xl font-bold text-income sm:text-2xl"
                />
              </p>
            </div>
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-income/30 bg-income/15 text-income">
              <ArrowDownLeft className="h-4 w-4" />
            </span>
          </div>
        </SpotlightCard>

        <SpotlightCard
          interactive
          className="fx-enter p-4 sm:p-5"
          style={{ animationDelay: '80ms' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.06em] text-fg-muted uppercase">Expenses</p>
              <p className="mt-1.5">
                <AnimatedNumber
                  value={totalExpenses}
                  noDecimals
                  className="fx-hero-amount text-xl font-bold text-expense sm:text-2xl"
                />
              </p>
            </div>
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-expense/30 bg-expense/15 text-expense">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </div>
        </SpotlightCard>

        <SpotlightCard
          interactive
          className="fx-enter p-4 sm:p-5"
          style={{ animationDelay: '120ms' }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.06em] text-fg-muted uppercase">Cashback</p>
              <p className="mt-1.5">
                <AnimatedNumber
                  value={cashback}
                  noDecimals
                  className="fx-hero-amount text-xl font-bold text-cashback sm:text-2xl"
                />
              </p>
            </div>
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-cashback/30 bg-cashback/15 text-cashback">
              <Sparkles className="h-4 w-4" />
            </span>
          </div>
        </SpotlightCard>
      </section>

      {/* Bento Row: Top Spending Categories + 6-Month Spent vs. Invested & Budget Pace */}
      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
        {/* Top Spending Categories */}
        <SpotlightCard
          className="fx-enter p-5 sm:p-6"
          style={{ animationDelay: '160ms' }}
        >
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 className="fx-heading text-sm font-semibold text-fg">
              Top Spending Categories
            </h2>
            <span className="tabular-nums text-[11px] text-fg-muted">
              {formatMonthLabel(selectedMonth)}
            </span>
          </div>

          {categoryBreakdown.length === 0 ? (
            <p className="py-12 text-center text-xs text-fg-muted">
              No spending recorded for this selection.
            </p>
          ) : (
            <div className="space-y-3.5">
              {categoryBreakdown.map((item) => (
                <div key={item.name} className="flex items-center gap-3">
                  <CategoryIconTile category={item.name} size="sm" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-fg">
                        {item.name}
                      </span>
                      <span className="tabular-nums shrink-0 text-fg-muted">
                        <AnimatedNumber
                          value={item.value}
                          noDecimals
                          className="font-semibold text-fg"
                        />{' '}
                        <span>({item.pct}%)</span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-elevated">
                      <div
                        className={`fx-bar-shimmer h-full rounded-full transition-all duration-300 ${item.barClass}`}
                        style={{ width: `${item.barWidthPct}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SpotlightCard>

        {/* 6-Month Spent vs. Invested + Budget Pace Bar */}
        <SpotlightCard
          className="fx-enter flex flex-col justify-between gap-5 p-5 sm:p-6"
          style={{ animationDelay: '200ms' }}
        >
          <div>
            <div className="mb-4 flex items-baseline justify-between gap-2">
              <h2 className="fx-heading text-sm font-semibold text-fg">
                6-Month Spent vs. Invested
              </h2>
              <span className="text-[11px] text-fg-muted">
                Monthly comparison
              </span>
            </div>

            {sixMonthTrend.length === 0 ? (
              <div className="flex h-[240px] items-center justify-center text-center">
                <p className="text-xs font-medium text-fg-muted">
                  Add entries to see 6-month trends
                </p>
              </div>
            ) : (
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={sixMonthTrend}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke={chartColors.grid}
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: chartColors.axisTick }}
                      axisLine={{ stroke: chartColors.grid }}
                      tickLine={false}
                    />
                    <YAxis
                      tickFormatter={(v: number) => formatINRShort(v)}
                      tick={{ fontSize: 11, fill: chartColors.axisTick }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<TrendTooltip />} />
                    <Legend wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
                    <Bar
                      dataKey="spent"
                      name="Spent"
                      fill={chartColors.spent}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={24}
                    />
                    <Bar
                      dataKey="invested"
                      name="Invested"
                      fill={chartColors.invested}
                      radius={[4, 4, 0, 0]}
                      maxBarSize={24}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {showBudgetBar && (
            <div className="border-t border-border pt-4">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-fg">
                  Budget Pace
                </span>
                <span className="tabular-nums text-xs text-fg-muted">
                  <AnimatedNumber
                    value={totalExpenses}
                    noDecimals
                    className={`font-semibold ${
                      isOverBudget ? 'text-expense' : 'text-fg'
                    }`}
                  />
                  {' / '}
                  <AnimatedNumber value={monthlyBudget} noDecimals /> spent (
                  {budgetPct}%)
                </span>
              </div>

              <div className="relative h-2.5 w-full overflow-visible rounded-full bg-surface-elevated">
                <div
                  className={`fx-bar-shimmer h-full rounded-full transition-all duration-300 ${
                    isOverBudget
                      ? 'bg-expense'
                      : budgetPct >= 85
                        ? 'bg-cashback'
                        : 'bg-income'
                  }`}
                  style={{ width: `${budgetPct}%` }}
                />
                {/* Pace tick mark showing where today sits in the month */}
                <div
                  title={`Day ${new Date().getDate()} of ${getDaysInMonth(selectedMonth)} (${pacePct}%)`}
                  className="absolute top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-fg/70"
                  style={{ left: `${pacePct}%` }}
                />
              </div>
            </div>
          )}
        </SpotlightCard>
      </div>

      {/* Recent Activity Preview (Last 5 Entries) */}
      <SpotlightCard
        className="fx-enter p-5 sm:p-6"
        style={{ animationDelay: '240ms' }}
      >
        <div className="mb-3.5 flex items-center justify-between gap-2">
          <h2 className="fx-heading text-sm font-semibold text-fg">Recent Activity</h2>
          <button
            type="button"
            onClick={() => onNavigate?.('transactions')}
            className="text-xs font-medium text-fg-muted transition-colors duration-150 hover:text-fg motion-reduce:transition-none"
          >
            View all →
          </button>
        </div>

        <div className="divide-y divide-border">
          {recentActivity.map((tx) => {
            const isIncome = tx.type === 'CR';
            return (
              <div
                key={tx.id}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <CategoryIconTile category={tx.category} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-fg sm:text-sm">
                      {tx.description?.trim() || tx.category}
                    </p>
                    <p className="tabular-nums mt-0.5 text-[11px] text-fg-muted">
                      {tx.category} · {formatDateDisplay(tx.date)}
                    </p>
                  </div>
                </div>

                <AnimatedNumber
                  value={isIncome ? tx.amount : -tx.amount}
                  showSign
                  noDecimals
                  className={`shrink-0 text-xs font-semibold sm:text-sm ${
                    isIncome ? 'text-income' : 'text-fg'
                  }`}
                />
              </div>
            );
          })}
        </div>
      </SpotlightCard>
    </div>
  );
}
