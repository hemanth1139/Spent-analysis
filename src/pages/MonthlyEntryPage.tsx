import { Calendar, Check, Copy, Pencil, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getCategoryDirection } from '../data/defaults';
import type { CategoryDef, Transaction } from '../types';
import { formatINR, formatMonthLabel, getPreviousMonthKey, getTodayISO } from '../utils/format';

const CATEGORY_DOT_CLASS: Record<string, string> = {
  'Food & Dining': 'bg-cat-food',
  Groceries: 'bg-cat-groceries',
  'Transportation & Travel': 'bg-cat-transport',
  'Education & College': 'bg-cat-education',
  'Entertainment & Subscriptions': 'bg-cat-entertainment',
  'Mobile & Internet': 'bg-cat-mobile',
  'Pharmacy & Healthcare': 'bg-expense',
  'Online Shopping': 'bg-cashback',
  Investments: 'bg-stocks',
  'Personal Care': 'bg-lic',
  'Family & Friends': 'bg-cat-food',
  'Other Bills': 'bg-fg-subtle',
  'Service & Account Charges': 'bg-fg-muted',
  Insurance: 'bg-lic',
  Miscellaneous: 'bg-fg-subtle',
  'Cashback Earned': 'bg-cashback',
  'Pocket Money': 'bg-income',
  Scholarship: 'bg-mf',
  Freelancing: 'bg-stocks',
  'Gifts Received': 'bg-lic',
  'Other Income': 'bg-income',
  'Income / Credits': 'bg-income',
};

const RECURRING_BILL_CATEGORIES = new Set([
  'Mobile & Internet',
  'Entertainment & Subscriptions',
  'Insurance',
  'Other Bills',
  'Education & College',
  'Service & Account Charges',
]);

const QUICK_PRESETS = [100, 250, 500] as const;

function getCategoryDotClass(categoryName: string): string {
  return CATEGORY_DOT_CLASS[categoryName] ?? 'bg-fg-subtle';
}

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
    if (tx.entryKind === 'ledger') continue; // ledger entries are tracked separately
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
  const [focusedCat, setFocusedCat] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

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

  const prevMonthKey = /^\d{4}-\d{2}$/.test(monthKey)
    ? getPreviousMonthKey(monthKey, 1)
    : '';

  const prevSavedAmounts = useMemo(
    () => (prevMonthKey ? getSavedAmountsForMonth(prevMonthKey, transactions) : {}),
    [prevMonthKey, transactions]
  );

  // Show visible categories + any hidden category that already has a saved amount in this month
  const { expenseCategories, incomeCategories } = useMemo(() => {
    const visible = categories.filter(
      (c) => !c.hidden || (savedAmounts[c.name] ?? 0) > 0
    );
    return {
      expenseCategories: visible.filter((c) => getCategoryDirection(c) === 'DR'),
      incomeCategories: visible.filter((c) => getCategoryDirection(c) === 'CR'),
    };
  }, [categories, savedAmounts]);

  // Effective new total for a category: override wins, else saved + additive input
  const effectiveTotal = (catName: string): number => {
    if (catName in overrides) {
      const v = Number(overrides[catName]);
      return Number.isFinite(v) && v >= 0 ? v : 0;
    }
    return (savedAmounts[catName] ?? 0) + parsePositive(amounts[catName]);
  };

  const hasAnyEdit = useMemo(() => {
    const hasAdd = Object.values(amounts).some((v) => parsePositive(v) > 0);
    const hasOverride = Object.entries(overrides).some(([k, v]) => {
      const t = v.trim() === '' ? 0 : Number(v);
      const eff = Number.isFinite(t) && t >= 0 ? t : 0;
      return eff !== (savedAmounts[k] ?? 0);
    });
    return hasAdd || hasOverride;
  }, [amounts, overrides, savedAmounts]);

  useEffect(() => {
    onDirtyChange?.(hasAnyEdit);
    return () => onDirtyChange?.(false);
  }, [hasAnyEdit, onDirtyChange]);

  const {
    addingSpent,
    addingReceived,
    newTotalSpent,
    newTotalReceived,
    newLeftOver,
  } = useMemo(() => {
    let addSpent = 0;
    let totalSpent = 0;
    let addRec = 0;
    let totalRec = 0;
    for (const cat of expenseCategories) {
      const total = effectiveTotal(cat.name);
      totalSpent += total;
      addSpent += Math.max(0, total - (savedAmounts[cat.name] ?? 0));
    }
    for (const cat of incomeCategories) {
      const total = effectiveTotal(cat.name);
      totalRec += total;
      addRec += Math.max(0, total - (savedAmounts[cat.name] ?? 0));
    }

    return {
      addingSpent: addSpent,
      addingReceived: addRec,
      newTotalSpent: totalSpent,
      newTotalReceived: totalRec,
      newLeftOver: totalRec - totalSpent,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amounts, overrides, expenseCategories, incomeCategories, savedAmounts]);

  const hasPrevMonthData = useMemo(
    () => Object.values(prevSavedAmounts).some((amt) => amt > 0),
    [prevSavedAmounts]
  );

  const hasPrevFixedBills = useMemo(
    () =>
      Object.entries(prevSavedAmounts).some(
        ([cat, amt]) => RECURRING_BILL_CATEGORIES.has(cat) && amt > 0
      ),
    [prevSavedAmounts]
  );

  const confirmDiscardIfDirty = (): boolean => {
    if (!hasAnyEdit) return true;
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
    const copied: Record<string, string> = {};
    for (const [cat, amt] of Object.entries(prevSavedAmounts)) {
      if (amt > 0) copied[cat] = String(amt);
    }
    setAmounts(copied);
    setOverrides({});
  };

  const handleCopyFixedBills = () => {
    if (!prevMonthKey) return;
    const nextAmounts = { ...amounts };
    const nextOverrides = { ...overrides };
    for (const [cat, amt] of Object.entries(prevSavedAmounts)) {
      if (RECURRING_BILL_CATEGORIES.has(cat) && amt > 0) {
        nextAmounts[cat] = String(amt);
        delete nextOverrides[cat];
      }
    }
    setAmounts(nextAmounts);
    setOverrides(nextOverrides);
  };

  const handleResetEdits = () => {
    setAmounts({});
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

  const handleAddPreset = (catName: string, preset: number) => {
    const overriding = catName in overrides;
    if (overriding) {
      const cur = Number(overrides[catName]);
      const base = Number.isFinite(cur) && cur >= 0 ? cur : 0;
      setOverrides((prev) => ({ ...prev, [catName]: String(base + preset) }));
    } else {
      const base = parsePositive(amounts[catName]);
      setAmounts((prev) => ({ ...prev, [catName]: String(base + preset) }));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}$/.test(monthKey)) return;

    const entries: Array<{ category: string; amount: number; type: 'DR' | 'CR' }> = [];

    const dirByName = new Map(categories.map((c) => [c.name, getCategoryDirection(c)]));
    for (const cat of expenseCategories) {
      const combined = effectiveTotal(cat.name);
      if (combined > 0) {
        entries.push({ category: cat.name, amount: combined, type: 'DR' });
      }
    }
    for (const cat of incomeCategories) {
      const combined = effectiveTotal(cat.name);
      if (combined > 0) {
        entries.push({ category: cat.name, amount: combined, type: 'CR' });
      }
    }

    // Preserve any saved categories not currently in the category lists
    const handledCats = new Set<string>([
      ...expenseCategories.map((c) => c.name),
      ...incomeCategories.map((c) => c.name),
    ]);
    for (const [catName, existing] of Object.entries(savedAmounts)) {
      if (!handledCats.has(catName) && existing > 0) {
        entries.push({
          category: catName,
          amount: existing,
          type: dirByName.get(catName) ?? 'DR',
        });
      }
    }

    setAmounts({});
    setOverrides({});
    setFocusedCat(null);
    setJustSaved(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setJustSaved(false);
      savedTimerRef.current = null;
    }, 1500);
    onSaveMonth(monthKey, entries);
  };

  const renderCategoryRow = (cat: CategoryDef) => {
    const saved = savedAmounts[cat.name] ?? 0;
    const lastMo = prevSavedAmounts[cat.name] ?? 0;
    const overriding = cat.name in overrides;
    const addedVal = parsePositive(amounts[cat.name]);
    const nextTotal = effectiveTotal(cat.name);
    const showPreview = overriding ? nextTotal !== saved : addedVal > 0;
    const isFocused = focusedCat === cat.name;

    return (
      <div
        key={cat.id}
        className="flex min-h-[44px] flex-col gap-2 rounded-lg px-3 py-2.5 transition-colors odd:bg-surface-hover/25 hover:bg-surface-hover/60 sm:flex-row sm:items-start sm:justify-between sm:gap-3"
      >
        <div className="min-w-0 flex-1 sm:pt-1.5">
          <div className="flex items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${getCategoryDotClass(cat.name)}`}
            />
            <span className="truncate text-xs font-medium text-fg sm:text-sm">
              {cat.name}
            </span>
          </div>
          {(saved > 0 || lastMo > 0 || overriding) && (
            <div className="tabular-nums mt-0.5 flex flex-wrap items-center gap-1.5 pl-5 text-[11px] text-fg-muted">
              {saved > 0 && (
                <span>
                  Saved:{' '}
                  <span className="privacy-amount">
                    {formatINR(saved, { noDecimals: true })}
                  </span>
                  {overriding && ' → editing total'}
                </span>
              )}
              {saved > 0 && lastMo > 0 && <span aria-hidden="true">·</span>}
              {lastMo > 0 && (
                <span>
                  Last mo:{' '}
                  <span className="privacy-amount">
                    {formatINR(lastMo, { noDecimals: true })}
                  </span>
                </span>
              )}
              {saved > 0 && !overriding && (
                <button
                  type="button"
                  onClick={() => startEditTotal(cat.name)}
                  aria-label={`Edit total for ${cat.name}`}
                  title="Overwrite saved total"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
                >
                  <Pencil className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex w-full shrink-0 flex-col items-stretch sm:w-auto sm:items-end">
          <div className="flex items-center gap-2">
            {showPreview && (
              <span className="privacy-amount tabular-nums shrink-0 text-xs font-semibold text-fg-muted whitespace-nowrap">
                → {formatINR(nextTotal, { noDecimals: true })}
              </span>
            )}
            {renderAmountInput(
              cat.name,
              overriding
                ? `Set total for ${cat.name}`
                : `Add amount for ${cat.name}`
            )}
          </div>

          {isFocused && (
            <div className="mt-1.5 flex items-center justify-end gap-1.5">
              {QUICK_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => handleAddPreset(cat.name, preset)}
                  className="privacy-amount tabular-nums inline-flex min-h-[28px] items-center rounded-full border border-border bg-bg px-2.5 py-0.5 text-[11px] font-medium text-fg-muted transition-colors hover:border-border-hover hover:bg-surface-hover hover:text-fg active:scale-95"
                >
                  +₹{preset}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderAmountInput = (catName: string, ariaLabel: string) => {
    const overriding = catName in overrides;
    return (
      <div className="relative w-full shrink-0 sm:w-36">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-medium text-fg-muted">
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
          onFocus={() => setFocusedCat(catName)}
          onBlur={() => setFocusedCat((cur) => (cur === catName ? null : cur))}
          onChange={(e) =>
            overriding
              ? setOverrides((prev) => ({ ...prev, [catName]: e.target.value }))
              : setAmounts((prev) => ({ ...prev, [catName]: e.target.value }))
          }
          className={`input-base tabular-nums min-h-[44px] w-full py-2 pr-3 pl-8 text-right text-sm font-semibold ${
            overriding ? 'border-border-hover' : ''
          }`}
        />
        {overriding && (
          <button
            type="button"
            onClick={() => clearOverride(catName)}
            aria-label={`Back to add mode for ${catName}`}
            title="Back to add mode"
            className="absolute -top-2 -right-2 inline-flex h-6 w-6 items-center justify-center rounded-full border border-border bg-surface text-fg-muted shadow-xs transition-colors hover:border-border-hover hover:text-fg"
          >
            <RotateCcw className="h-3 w-3" />
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="animate-view-enter mx-auto w-full max-w-5xl space-y-4 px-4 sm:space-y-6 sm:px-6">
      {/* Month Picker + Saved Month Pills */}
      <section className="card-surface rounded-xl p-4 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-fg">
              Monthly Entry
            </h2>
            <p className="mt-0.5 text-xs text-fg-muted">
              Enter new amounts below — they will be added to this month&apos;s totals
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {hasPrevFixedBills && (
              <button
                type="button"
                onClick={handleCopyFixedBills}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-2 text-xs font-medium text-fg-muted transition-colors hover:border-border-hover hover:bg-surface-hover hover:text-fg sm:min-h-9"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy fixed bills
              </button>
            )}
            {hasPrevMonthData && (
              <button
                type="button"
                onClick={handleCopyFromLastMonth}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-bg px-3.5 py-2 text-xs font-semibold text-fg-muted transition-colors hover:border-border-hover hover:bg-surface-hover hover:text-fg sm:min-h-9"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy from {formatMonthLabel(prevMonthKey)}
              </button>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:max-w-md">
          <div>
            <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-fg-muted">
              <Calendar className="h-3.5 w-3.5 text-fg-subtle" />
              Month
            </label>
            <input
              type="month"
              required
              value={monthKey}
              onChange={(e) => handleSelectMonth(e.target.value)}
              className="input-base tabular-nums min-h-[44px] w-full px-3.5 py-2 text-sm font-semibold"
            />
          </div>
        </div>

        {savedMonths.length > 0 && (
          <div className="mt-4 flex flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
            <span className="mr-1 shrink-0 text-[11px] font-medium text-fg-muted">
              Saved:
            </span>
            {savedMonths.slice(0, 6).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleSelectMonth(m)}
                className={`tabular-nums min-h-[36px] shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                  monthKey === m
                    ? 'bg-accent text-accent-fg'
                    : 'border border-border bg-bg text-fg-muted hover:bg-surface-hover hover:text-fg'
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
        className="card-surface rounded-xl p-4 sm:p-6"
      >
        <h3 className="mb-3 text-sm font-semibold text-fg">
          Add monthly totals
        </h3>
        <p className="mb-3 text-[11px] text-fg-muted">
          Type an amount to <span className="font-semibold text-fg">add</span> to the saved
          total, or tap the pencil next to a saved amount to{' '}
          <span className="font-semibold text-fg">overwrite</span> it directly. For
          individual entries with dates and descriptions, use the Transactions
          page.
        </p>

        <div className="space-y-5">
          <div>
            <h4 className="mb-1.5 text-[11px] font-semibold tracking-wide text-expense uppercase">
              Expenses
            </h4>
            <div className="grid grid-cols-1 gap-x-6 gap-y-1 lg:grid-cols-2">
              {expenseCategories.map(renderCategoryRow)}
            </div>
          </div>

          <div>
            <h4 className="mb-1.5 text-[11px] font-semibold tracking-wide text-income uppercase">
              Income
            </h4>
            <div className="grid grid-cols-1 gap-x-6 gap-y-1 lg:grid-cols-2">
              {incomeCategories.map(renderCategoryRow)}
            </div>
          </div>
        </div>

        {/* Live Summary */}
        <div className="mt-5 rounded-xl border border-border bg-bg p-4">
          {(addingSpent > 0 || addingReceived > 0 || hasAnyEdit) && (
            <p className="tabular-nums mb-3 text-xs font-medium text-fg">
              New total to add:{' '}
              <span className="privacy-amount">
                {addingSpent + addingReceived > 0
                  ? `+${formatINR(addingSpent + addingReceived, { noDecimals: true })}`
                  : formatINR(0, { noDecimals: true })}
              </span>
              {(addingSpent > 0 || addingReceived > 0) && (
                <span className="ml-1 font-normal text-fg-muted">
                  (
                  <span className="privacy-amount">
                    {formatINR(addingSpent, { noDecimals: true })}
                  </span>{' '}
                  spent
                  {addingReceived > 0 && (
                    <>
                      {' · '}
                      <span className="privacy-amount">
                        {formatINR(addingReceived, { noDecimals: true })}
                      </span>{' '}
                      received
                    </>
                  )}
                  )
                </span>
              )}
            </p>
          )}

          <div className="grid grid-cols-3 gap-3 text-center sm:text-left">
            <div>
              <p className="text-[11px] font-medium text-fg-muted">
                Month spent
              </p>
              <p className="privacy-amount tabular-nums mt-0.5 text-sm font-bold text-fg sm:text-base">
                {formatINR(newTotalSpent, { noDecimals: true })}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-fg-muted">
                Received
              </p>
              <p className="privacy-amount tabular-nums mt-0.5 text-sm font-bold text-income sm:text-base">
                {formatINR(newTotalReceived, { noDecimals: true })}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-fg-muted">
                {newLeftOver >= 0 ? 'Left over' : 'Status'}
              </p>
              <p
                className={`privacy-amount tabular-nums mt-0.5 text-sm font-bold sm:text-base ${
                  newLeftOver >= 0 ? 'text-income' : 'text-expense'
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
        <div className="sticky bottom-16 z-20 mt-4 flex items-center justify-between gap-3 rounded-xl border border-border bg-surface/95 p-3 shadow-lg backdrop-blur-md sm:p-4 md:bottom-0">
          <div className="min-w-0">
            <p className="text-[10px] font-medium tracking-wide text-fg-muted uppercase">
              New Total to Add
            </p>
            <p className="privacy-amount tabular-nums truncate text-sm font-bold text-fg">
              {addingSpent + addingReceived > 0
                ? `+${formatINR(addingSpent + addingReceived, { noDecimals: true })}`
                : hasAnyEdit
                  ? 'Editing totals'
                  : '—'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {hasAnyEdit && (
              <button
                type="button"
                onClick={handleResetEdits}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border bg-bg px-3.5 py-2 text-xs font-medium text-fg-muted transition-colors hover:border-border-hover hover:bg-surface-hover hover:text-fg"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            <button
              type="submit"
              disabled={!hasAnyEdit && !justSaved}
              className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-all duration-150 ${
                hasAnyEdit || justSaved
                  ? 'cursor-pointer bg-accent text-accent-fg hover:bg-accent-hover active:scale-[0.98]'
                  : 'cursor-not-allowed border border-border bg-surface-hover text-fg-subtle'
              }`}
            >
              <Check className="h-4 w-4" />
              {justSaved ? 'Saved' : 'Save Changes'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
