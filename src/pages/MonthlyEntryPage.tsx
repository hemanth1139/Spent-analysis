import { Calendar, Check, Copy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { INCOME_CATEGORY } from '../data/defaults';
import type { CategoryDef, Transaction } from '../types';
import { formatINR, formatMonthLabel, getPreviousMonthKey, getTodayISO } from '../utils/format';

interface MonthlyEntryPageProps {
  categories: CategoryDef[];
  transactions: Transaction[];
  initialMonth?: string;
  onSaveMonth: (
    monthKey: string,
    entries: Array<{ category: string; amount: number; type: 'DR' | 'CR' }>
  ) => void;
}

function getSavedAmountsForMonth(
  monthKey: string,
  transactions: Transaction[]
): Record<string, number> {
  const sums: Record<string, number> = {};
  for (const tx of transactions) {
    if (tx.monthKey !== monthKey) continue;
    sums[tx.category] = (sums[tx.category] ?? 0) + tx.amount;
  }
  return sums;
}

export function MonthlyEntryPage({
  categories,
  transactions,
  initialMonth,
  onSaveMonth,
}: MonthlyEntryPageProps) {
  const currentMonth = getTodayISO().slice(0, 7);
  const startMonth =
    initialMonth && /^\d{4}-\d{2}$/.test(initialMonth) ? initialMonth : currentMonth;

  const [monthKey, setMonthKey] = useState<string>(startMonth);
  // Inputs always start empty so user enters only new amounts to add
  const [amounts, setAmounts] = useState<Record<string, string>>({});

  const savedMonths = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      if (/^\d{4}-\d{2}$/.test(tx.monthKey)) set.add(tx.monthKey);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions]);

  const savedAmounts = useMemo(
    () => getSavedAmountsForMonth(monthKey, transactions),
    [monthKey, transactions]
  );

  // Show visible categories + any hidden category that already has a saved amount in this month
  const displayCategories = useMemo(
    () =>
      categories.filter((c) => {
        if (c.name === INCOME_CATEGORY) return false;
        if (!c.hidden) return true;
        return (savedAmounts[c.name] ?? 0) > 0;
      }),
    [categories, savedAmounts]
  );

  const {
    addingSpent,
    addingReceived,
    newTotalSpent,
    newTotalReceived,
    newLeftOver,
  } = useMemo(() => {
    let addSpent = 0;
    let totalSpent = 0;
    for (const cat of displayCategories) {
      const existing = savedAmounts[cat.name] ?? 0;
      const val = Number(amounts[cat.name]);
      const add = Number.isFinite(val) && val > 0 ? val : 0;
      addSpent += add;
      totalSpent += existing + add;
    }
    const existingRec = savedAmounts[INCOME_CATEGORY] ?? 0;
    const recVal = Number(amounts[INCOME_CATEGORY]);
    const addRec = Number.isFinite(recVal) && recVal > 0 ? recVal : 0;
    const totalRec = existingRec + addRec;

    return {
      addingSpent: addSpent,
      addingReceived: addRec,
      newTotalSpent: totalSpent,
      newTotalReceived: totalRec,
      newLeftOver: totalRec - totalSpent,
    };
  }, [amounts, displayCategories, savedAmounts]);

  const prevMonthKey = /^\d{4}-\d{2}$/.test(monthKey)
    ? getPreviousMonthKey(monthKey, 1)
    : '';
  const hasPrevMonthData = useMemo(
    () => Boolean(prevMonthKey) && transactions.some((tx) => tx.monthKey === prevMonthKey),
    [prevMonthKey, transactions]
  );

  const handleSelectMonth = (nextMonth: string) => {
    setMonthKey(nextMonth);
    setAmounts({});
  };

  const handleCopyFromLastMonth = () => {
    if (!prevMonthKey) return;
    const prevSaved = getSavedAmountsForMonth(prevMonthKey, transactions);
    const copied: Record<string, string> = {};
    for (const [cat, amt] of Object.entries(prevSaved)) {
      if (amt > 0) copied[cat] = String(amt);
    }
    setAmounts(copied);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}$/.test(monthKey)) return;

    const entries: Array<{ category: string; amount: number; type: 'DR' | 'CR' }> = [];

    const existingRec = savedAmounts[INCOME_CATEGORY] ?? 0;
    const recVal = Number(amounts[INCOME_CATEGORY]);
    const addRec = Number.isFinite(recVal) && recVal > 0 ? recVal : 0;
    const combinedRec = existingRec + addRec;
    if (combinedRec > 0) {
      entries.push({ category: INCOME_CATEGORY, amount: combinedRec, type: 'CR' });
    }

    const handledCats = new Set<string>([INCOME_CATEGORY]);
    for (const cat of categories) {
      if (cat.name === INCOME_CATEGORY) continue;
      handledCats.add(cat.name);
      const existing = savedAmounts[cat.name] ?? 0;
      const val = Number(amounts[cat.name]);
      const add = Number.isFinite(val) && val > 0 ? val : 0;
      const combined = existing + add;
      if (combined > 0) {
        entries.push({ category: cat.name, amount: combined, type: 'DR' });
      }
    }

    // Preserve any saved categories not currently in categories list
    for (const [catName, existing] of Object.entries(savedAmounts)) {
      if (!handledCats.has(catName) && existing > 0) {
        entries.push({ category: catName, amount: existing, type: 'DR' });
      }
    }

    setAmounts({});
    onSaveMonth(monthKey, entries);
  };

  const savedIncome = savedAmounts[INCOME_CATEGORY] ?? 0;

  return (
    <div className="mx-auto max-w-2xl space-y-4 sm:space-y-6">
      {/* Month Picker + Saved Month Pills */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
              Monthly Entry
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Enter new amounts below — they will be added to this month&apos;s totals
            </p>
          </div>

          {hasPrevMonthData && (
            <button
              type="button"
              onClick={handleCopyFromLastMonth}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#6D28D9] transition hover:bg-violet-50 sm:min-h-9 dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-[#8B5CF6] dark:hover:bg-[#8B5CF6]/15"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy from {formatMonthLabel(prevMonthKey)}
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-slate-300">
              <Calendar className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#8B5CF6]" />
              Month
            </label>
            <input
              type="month"
              required
              value={monthKey}
              onChange={(e) => handleSelectMonth(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm font-semibold text-[#0F172A] outline-none focus:border-[#6D28D9] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100 dark:focus:border-[#8B5CF6]"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#047857] dark:text-emerald-400">
                Add money received (₹)
              </label>
              {savedIncome > 0 && (
                <span className="tabular-nums text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                  Saved: {formatINR(savedIncome, { noDecimals: true })}
                </span>
              )}
            </div>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              placeholder="0"
              value={amounts[INCOME_CATEGORY] ?? ''}
              onChange={(e) =>
                setAmounts((prev) => ({
                  ...prev,
                  [INCOME_CATEGORY]: e.target.value,
                }))
              }
              className="tabular-nums min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm font-semibold text-[#0F172A] outline-none focus:border-[#047857] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
            />
          </div>
        </div>

        {savedMonths.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              Saved:
            </span>
            {savedMonths.slice(0, 6).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleSelectMonth(m)}
                className={`min-h-[36px] rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  monthKey === m
                    ? 'bg-[#6D28D9] text-white dark:bg-[#8B5CF6]'
                    : 'bg-[#F8FAFC] text-[#475569] hover:bg-slate-200/70 dark:bg-[#0F1420] dark:text-slate-300 dark:hover:bg-[#2A3346]'
                }`}
              >
                {formatMonthLabel(m)}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Spending Categories Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]"
      >
        <h3 className="mb-3 text-sm font-semibold text-[#0F172A] dark:text-slate-100">
          Add spending by category
        </h3>

        <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A3346]">
          {displayCategories.map((cat) => {
            const saved = savedAmounts[cat.name] ?? 0;
            return (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: cat.color }}
                    />
                    <span className="truncate text-xs font-medium text-[#0F172A] sm:text-sm dark:text-slate-100">
                      {cat.name}
                    </span>
                  </div>
                  {saved > 0 && (
                    <p className="tabular-nums mt-0.5 pl-5 text-[11px] text-[#64748B] dark:text-slate-400">
                      Saved: {formatINR(saved, { noDecimals: true })}
                    </p>
                  )}
                </div>

                <div className="relative w-36 shrink-0 sm:w-44">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-medium text-[#64748B]">
                    +₹
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder="0"
                    aria-label={`Add amount spent in ${cat.name}`}
                    value={amounts[cat.name] ?? ''}
                    onChange={(e) =>
                      setAmounts((prev) => ({
                        ...prev,
                        [cat.name]: e.target.value,
                      }))
                    }
                    className="tabular-nums min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-3 pl-8 text-right text-sm font-semibold text-[#0F172A] outline-none focus:border-[#6D28D9] focus:bg-white dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100 dark:focus:border-[#8B5CF6] dark:focus:bg-[#181F2E]"
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Live Summary + Save */}
        <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#2A3346] dark:bg-[#0F1420]">
          {(addingSpent > 0 || addingReceived > 0) && (
            <p className="tabular-nums mb-3 text-xs font-medium text-[#6D28D9] dark:text-[#8B5CF6]">
              Adding now: +{formatINR(addingSpent, { noDecimals: true })} spent
              {addingReceived > 0
                ? ` · +${formatINR(addingReceived, { noDecimals: true })} received`
                : ''}
            </p>
          )}

          <div className="grid grid-cols-3 gap-3 text-center sm:text-left">
            <div>
              <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                Month spent
              </p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-[#0F172A] sm:text-base dark:text-slate-100">
                {formatINR(newTotalSpent, { noDecimals: true })}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                Received
              </p>
              <p className="tabular-nums mt-0.5 text-sm font-bold text-[#047857] sm:text-base dark:text-emerald-400">
                {formatINR(newTotalReceived, { noDecimals: true })}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                {newLeftOver >= 0 ? 'Left over' : 'Status'}
              </p>
              <p
                className={`tabular-nums mt-0.5 text-sm font-bold sm:text-base ${
                  newLeftOver >= 0
                    ? 'text-[#047857] dark:text-emerald-400'
                    : 'text-[#B91C1C] dark:text-red-400'
                }`}
              >
                {newLeftOver >= 0
                  ? formatINR(newLeftOver, { noDecimals: true })
                  : `Overspent by ${formatINR(Math.abs(newLeftOver), { noDecimals: true })}`}
              </p>
            </div>
          </div>

          <button
            type="submit"
            className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#6D28D9] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED]"
          >
            <Check className="h-4 w-4" />
            Add &amp; Save {formatMonthLabel(monthKey)}
          </button>
        </div>
      </form>
    </div>
  );
}
