import { Calendar, Check, Copy, Pencil, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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
  onDirtyChange?: (dirty: boolean) => void;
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

function parsePositive(raw: string | undefined): number {
  const val = Number(raw);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function MonthlyEntryPage({
  categories,
  transactions,
  initialMonth,
  onSaveMonth,
  onDirtyChange,
}: MonthlyEntryPageProps) {
  const currentMonth = getTodayISO().slice(0, 7);
  const startMonth =
    initialMonth && /^\d{4}-\d{2}$/.test(initialMonth) ? initialMonth : currentMonth;

  const [monthKey, setMonthKey] = useState<string>(startMonth);
  // Additive inputs: amounts to ADD on top of saved totals
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  // Override inputs: absolute new totals per category (edit-total mode)
  const [overrides, setOverrides] = useState<Record<string, string>>({});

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

  // Effective new total for a category: override wins, else saved + additive input
  const effectiveTotal = (catName: string): number => {
    if (catName in overrides) {
      const v = Number(overrides[catName]);
      return Number.isFinite(v) && v >= 0 ? v : 0;
    }
    return (savedAmounts[catName] ?? 0) + parsePositive(amounts[catName]);
  };

  const isDirty = useMemo(() => {
    const hasAdd = Object.values(amounts).some((v) => parsePositive(v) > 0);
    const hasOverride = Object.entries(overrides).some(([k, v]) => {
      const t = v.trim() === '' ? 0 : Number(v);
      const eff = Number.isFinite(t) && t >= 0 ? t : 0;
      return eff !== (savedAmounts[k] ?? 0);
    });
    return hasAdd || hasOverride;
  }, [amounts, overrides, savedAmounts]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => onDirtyChange?.(false);
  }, [isDirty, onDirtyChange]);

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
      const total = effectiveTotal(cat.name);
      totalSpent += total;
      addSpent += Math.max(0, total - (savedAmounts[cat.name] ?? 0));
    }
    const savedRec = savedAmounts[INCOME_CATEGORY] ?? 0;
    const totalRec = effectiveTotal(INCOME_CATEGORY);
    const addRec = Math.max(0, totalRec - savedRec);

    return {
      addingSpent: addSpent,
      addingReceived: addRec,
      newTotalSpent: totalSpent,
      newTotalReceived: totalRec,
      newLeftOver: totalRec - totalSpent,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amounts, overrides, displayCategories, savedAmounts]);

  const prevMonthKey = /^\d{4}-\d{2}$/.test(monthKey)
    ? getPreviousMonthKey(monthKey, 1)
    : '';
  const hasPrevMonthData = useMemo(
    () => Boolean(prevMonthKey) && transactions.some((tx) => tx.monthKey === prevMonthKey),
    [prevMonthKey, transactions]
  );

  const confirmDiscardIfDirty = (): boolean => {
    if (!isDirty) return true;
    return window.confirm(
      'You have unsaved changes. Discard them and continue?'
    );
  };

  const handleSelectMonth = (nextMonth: string) => {
    if (nextMonth === monthKey) return;
    if (!confirmDiscardIfDirty()) return;
    setMonthKey(nextMonth);
    setAmounts({});
    setOverrides({});
  };

  const handleCopyFromLastMonth = () => {
    if (!prevMonthKey) return;
    if (!confirmDiscardIfDirty()) return;
    const prevSaved = getSavedAmountsForMonth(prevMonthKey, transactions);
    const copied: Record<string, string> = {};
    for (const [cat, amt] of Object.entries(prevSaved)) {
      if (amt > 0) copied[cat] = String(amt);
    }
    setAmounts(copied);
    setOverrides({});
  };

  const startEditTotal = (catName: string) => {
    setOverrides((prev) => ({
      ...prev,
      [catName]: String(savedAmounts[catName] ?? 0),
    }));
    setAmounts((prev) => {
      const next = { ...prev };
      delete next[catName];
      return next;
    });
  };

  const clearOverride = (catName: string) => {
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[catName];
      return next;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}$/.test(monthKey)) return;

    const entries: Array<{ category: string; amount: number; type: 'DR' | 'CR' }> = [];

    const combinedRec = effectiveTotal(INCOME_CATEGORY);
    if (combinedRec > 0) {
      entries.push({ category: INCOME_CATEGORY, amount: combinedRec, type: 'CR' });
    }

    const handledCats = new Set<string>([INCOME_CATEGORY]);
    for (const cat of categories) {
      if (cat.name === INCOME_CATEGORY) continue;
      handledCats.add(cat.name);
      const combined = effectiveTotal(cat.name);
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
    setOverrides({});
    onSaveMonth(monthKey, entries);
  };

  const savedIncome = savedAmounts[INCOME_CATEGORY] ?? 0;

  const renderAmountInput = (catName: string, ariaLabel: string) => {
    const overriding = catName in overrides;
    return (
      <div className="relative w-full shrink-0 sm:w-40">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-medium text-[#64748B] dark:text-slate-400">
          {overriding ? '₹' : '+₹'}
        </span>
        <input
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          placeholder="0"
          aria-label={ariaLabel}
          value={overriding ? (overrides[catName] ?? '') : (amounts[catName] ?? '')}
          onChange={(e) =>
            overriding
              ? setOverrides((prev) => ({ ...prev, [catName]: e.target.value }))
              : setAmounts((prev) => ({ ...prev, [catName]: e.target.value }))
          }
          className={`tabular-nums min-h-[44px] w-full rounded-xl border bg-[#F8FAFC] py-2 pr-3 pl-8 text-right text-sm font-semibold outline-none dark:bg-[#0C0B09] dark:text-slate-100 ${
            overriding
              ? 'border-[#C9A22E] focus:border-[#C9A22E] dark:border-[#E7C86A] dark:focus:border-[#E7C86A]'
              : 'border-[#E2E8F0] text-[#0F172A] focus:border-[#C9A22E] dark:border-[#2B261C] dark:focus:border-[#E7C86A]'
          }`}
        />
        {overriding && (
          <button
            type="button"
            onClick={() => clearOverride(catName)}
            aria-label={`Back to add mode for ${catName}`}
            title="Back to add mode"
            className="absolute -top-2 -right-2 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#64748B] shadow-xs transition hover:text-[#0F172A] dark:border-[#2B261C] dark:bg-[#16140F] dark:text-slate-400 dark:hover:text-white"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="w-full space-y-4 sm:space-y-6">
      {/* Month Picker + Saved Month Pills */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2B261C] dark:bg-[#16140F]">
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
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#8A6D1F] transition hover:bg-[#F5ECD2] sm:min-h-9 dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-[#E7C86A] dark:hover:bg-[#E7C86A]/15"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy from {formatMonthLabel(prevMonthKey)}
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-slate-300">
              <Calendar className="h-3.5 w-3.5 text-[#8A6D1F] dark:text-[#E7C86A]" />
              Month
            </label>
            <input
              type="month"
              required
              value={monthKey}
              onChange={(e) => handleSelectMonth(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm font-semibold text-[#0F172A] outline-none focus:border-[#C9A22E] dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-100 dark:focus:border-[#E7C86A]"
            />
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#047857] dark:text-emerald-400">
                Add money received (₹)
              </label>
              {savedIncome > 0 && (
                <span className="tabular-nums flex items-center gap-1 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                  Saved: {formatINR(savedIncome, { noDecimals: true })}
                  {!(INCOME_CATEGORY in overrides) && (
                    <button
                      type="button"
                      onClick={() => startEditTotal(INCOME_CATEGORY)}
                      aria-label="Edit total for money received"
                      title="Overwrite saved total"
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#64748B] transition hover:bg-[#F5ECD2] hover:text-[#8A6D1F] dark:text-slate-400 dark:hover:bg-[#E7C86A]/15 dark:hover:text-[#E7C86A]"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                  )}
                </span>
              )}
            </div>
            {renderAmountInput(INCOME_CATEGORY, 'Add or set money received')}
          </div>
        </div>

        {savedMonths.length > 0 && (
          <div className="mt-4 flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            <span className="mr-1 shrink-0 text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              Saved:
            </span>
            {savedMonths.slice(0, 6).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleSelectMonth(m)}
                className={`min-h-[36px] shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition ${
                  monthKey === m
                    ? 'bg-[#D4AF37] text-[#1C1503] dark:bg-[#E7C86A] dark:text-[#1C1503]'
                    : 'bg-[#F8FAFC] text-[#475569] hover:bg-slate-200/70 dark:bg-[#0C0B09] dark:text-slate-300 dark:hover:bg-[#2B261C]'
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
        className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2B261C] dark:bg-[#16140F]"
      >
        <h3 className="mb-3 text-sm font-semibold text-[#0F172A] dark:text-slate-100">
          Add spending by category
        </h3>
        <p className="mb-3 text-[11px] text-[#64748B] dark:text-slate-400">
          Type an amount to <span className="font-semibold">add</span> to the saved
          total, or tap the pencil next to a saved amount to{' '}
          <span className="font-semibold">overwrite</span> it directly.
        </p>

        <div className="grid grid-cols-1 gap-x-6 lg:grid-cols-2">
          {displayCategories.map((cat) => {
            const saved = savedAmounts[cat.name] ?? 0;
            const overriding = cat.name in overrides;
            return (
              <div
                key={cat.id}
                className="flex flex-col gap-2.5 border-b border-[#F8FAFC] py-3 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-3 dark:border-[#0C0B09]"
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
                    <div className="tabular-nums mt-0.5 flex items-center gap-1.5 pl-5 text-[11px] text-[#64748B] dark:text-slate-400">
                      <span>
                        Saved: {formatINR(saved, { noDecimals: true })}
                        {overriding && ' → editing total'}
                      </span>
                      {!overriding && (
                        <button
                          type="button"
                          onClick={() => startEditTotal(cat.name)}
                          aria-label={`Edit total for ${cat.name}`}
                          title="Overwrite saved total"
                          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#64748B] transition hover:bg-[#F5ECD2] hover:text-[#8A6D1F] dark:text-slate-400 dark:hover:bg-[#E7C86A]/15 dark:hover:text-[#E7C86A]"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {renderAmountInput(
                  cat.name,
                  overriding
                    ? `Set total for ${cat.name}`
                    : `Add amount spent in ${cat.name}`
                )}
              </div>
            );
          })}
        </div>

        {/* Live Summary */}
        <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-[#2B261C] dark:bg-[#0C0B09]">
          {(addingSpent > 0 || addingReceived > 0 || isDirty) && (
            <p className="tabular-nums mb-3 text-xs font-medium text-[#8A6D1F] dark:text-[#E7C86A]">
              New total to add:{' '}
              {addingSpent + addingReceived > 0
                ? `+${formatINR(addingSpent + addingReceived, { noDecimals: true })}`
                : formatINR(0, { noDecimals: true })}
              {(addingSpent > 0 || addingReceived > 0) && (
                <span className="ml-1 font-normal text-[#64748B] dark:text-slate-400">
                  ({formatINR(addingSpent, { noDecimals: true })} spent
                  {addingReceived > 0
                    ? ` · ${formatINR(addingReceived, { noDecimals: true })} received`
                    : ''}
                  )
                </span>
              )}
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
        </div>

        {/* Sticky Save Bar */}
        <div className="sticky bottom-[76px] z-20 mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white/95 p-3 shadow-lg backdrop-blur-md sm:p-4 lg:bottom-4 dark:border-[#2B261C] dark:bg-[#16140F]/95">
          <div className="min-w-0">
            <p className="text-[10px] font-medium tracking-wide text-[#64748B] uppercase dark:text-slate-400">
              New Total to Add
            </p>
            <p className="tabular-nums truncate text-sm font-bold text-[#0F172A] dark:text-slate-100">
              {addingSpent + addingReceived > 0
                ? `+${formatINR(addingSpent + addingReceived, { noDecimals: true })}`
                : isDirty
                  ? 'Editing totals'
                  : '—'}
            </p>
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#1C1503] shadow-xs transition hover:bg-[#C9A22E] dark:bg-[#E7C86A] dark:hover:bg-[#F0D78C] dark:text-[#1C1503]"
          >
            <Check className="h-4 w-4" />
            Save Changes
          </button>
        </div>
      </form>
    </div>
  );
}
