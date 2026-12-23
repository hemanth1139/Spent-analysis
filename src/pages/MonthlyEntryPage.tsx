import { useEffect, useMemo, useRef, useState } from 'react';
import { getCategoryDirection, INCOME_CATEGORY } from '../data/defaults';
import type { CategoryDef, Transaction } from '../types';
import {
  formatINR,
  getPreviousMonthKey,
  getTodayISO,
} from '../utils/format';

const DEFAULT_FIXED_BILL_NAMES = new Set([
  'Mobile & Internet',
  'Entertainment & Subscriptions',
  'Insurance',
  'Other Bills',
]);

export interface MonthlyEntryPageProps {
  categories: CategoryDef[];
  transactions: Transaction[];
  initialMonth?: string;
  fixedBillCategoryIds?: string[];
  onSaveMonth: (
    monthKey: string,
    entries: Array<{ category: string; amount: number; type: 'DR' | 'CR' }>
  ) => void;
  onDirtyChange?: (dirty: boolean) => void;
}

function getSavedAmountsForMonth(
  monthKey: string,
  transactions: Transaction[]
): { spentByCategory: Record<string, number>; received: number } {
  const spentByCategory: Record<string, number> = {};
  let received = 0;

  for (const tx of transactions) {
    if (tx.monthKey !== monthKey) continue;
    if (tx.entryKind === 'ledger') continue;
    if (tx.type === 'CR') {
      received += tx.amount;
    } else {
      spentByCategory[tx.category] =
        (spentByCategory[tx.category] ?? 0) + tx.amount;
    }
  }

  return { spentByCategory, received };
}

function parseNonNegative(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return 0;
  const val = Number(cleaned);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function sanitizeDecimalInput(raw: string): string {
  const sanitized = raw.replace(/[^0-9.]/g, '');
  const parts = sanitized.split('.');
  return parts.length > 2
    ? `${parts[0]}.${parts.slice(1).join('')}`
    : sanitized;
}

function buildInitialInputs(
  spendingCategories: CategoryDef[],
  spentByCategory: Record<string, number>
): Record<string, string> {
  const next: Record<string, string> = {};
  for (const cat of spendingCategories) {
    const saved = spentByCategory[cat.name] ?? 0;
    next[cat.name] = saved > 0 ? String(saved) : '';
  }
  return next;
}

export function MonthlyEntryPage({
  categories,
  transactions,
  initialMonth,
  fixedBillCategoryIds,
  onSaveMonth,
  onDirtyChange,
}: MonthlyEntryPageProps) {
  const currentMonth = getTodayISO().slice(0, 7);
  const startMonth =
    initialMonth && /^\d{4}-\d{2}$/.test(initialMonth)
      ? initialMonth
      : currentMonth;

  const [monthKey, setMonthKey] = useState<string>(startMonth);
  const [justSaved, setJustSaved] = useState(false);
  const savedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current !== null) {
        window.clearTimeout(savedTimerRef.current);
      }
    };
  }, []);

  const spendingCategories = useMemo(
    () =>
      categories.filter(
        (cat) => !cat.hidden && getCategoryDirection(cat) === 'DR'
      ),
    [categories]
  );

  const { spentByCategory: savedAmounts, received: savedReceived } = useMemo(
    () => getSavedAmountsForMonth(monthKey, transactions),
    [monthKey, transactions]
  );

  const prevMonthKey = /^\d{4}-\d{2}$/.test(monthKey)
    ? getPreviousMonthKey(monthKey, 1)
    : '';

  const { spentByCategory: prevSavedAmounts, received: prevSavedReceived } =
    useMemo(
      () =>
        prevMonthKey
          ? getSavedAmountsForMonth(prevMonthKey, transactions)
          : { spentByCategory: {}, received: 0 },
      [prevMonthKey, transactions]
    );

  const [receivedInput, setReceivedInput] = useState<string>(() =>
    savedReceived > 0 ? String(savedReceived) : ''
  );
  const [inputs, setInputs] = useState<Record<string, string>>(() =>
    buildInitialInputs(spendingCategories, savedAmounts)
  );

  // Re-initialize inputs from savedAmounts & savedReceived whenever monthKey or saved data changes
  useEffect(() => {
    setReceivedInput(savedReceived > 0 ? String(savedReceived) : '');
    setInputs(buildInitialInputs(spendingCategories, savedAmounts));
  }, [monthKey, savedAmounts, savedReceived, spendingCategories]);

  const isDirty = useMemo(() => {
    if (parseNonNegative(receivedInput) !== savedReceived) return true;
    for (const cat of spendingCategories) {
      const currentVal = parseNonNegative(inputs[cat.name]);
      const savedVal = savedAmounts[cat.name] ?? 0;
      if (currentVal !== savedVal) return true;
    }
    return false;
  }, [receivedInput, savedReceived, spendingCategories, inputs, savedAmounts]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => onDirtyChange?.(false);
  }, [isDirty, onDirtyChange]);

  const liveReceived = useMemo(
    () => parseNonNegative(receivedInput),
    [receivedInput]
  );

  const liveSpent = useMemo(() => {
    let sum = 0;
    for (const cat of spendingCategories) {
      sum += parseNonNegative(inputs[cat.name]);
    }
    return sum;
  }, [spendingCategories, inputs]);

  const liveBalance = liveReceived - liveSpent;
  const isOverspent = liveBalance < 0;

  const fixedBillSet = useMemo(() => {
    if (fixedBillCategoryIds && fixedBillCategoryIds.length > 0) {
      const idSet = new Set(fixedBillCategoryIds);
      return new Set(
        spendingCategories.filter((c) => idSet.has(c.id)).map((c) => c.name)
      );
    }
    return DEFAULT_FIXED_BILL_NAMES;
  }, [fixedBillCategoryIds, spendingCategories]);

  const hasPrevFixedBills = useMemo(
    () =>
      spendingCategories.some(
        (cat) =>
          fixedBillSet.has(cat.name) && (prevSavedAmounts[cat.name] ?? 0) > 0
      ),
    [spendingCategories, fixedBillSet, prevSavedAmounts]
  );

  const handleCopyFixedBills = () => {
    setInputs((prev) => {
      const next = { ...prev };
      for (const cat of spendingCategories) {
        if (!fixedBillSet.has(cat.name)) continue;
        const prevAmt = prevSavedAmounts[cat.name] ?? 0;
        if (prevAmt > 0) {
          next[cat.name] = String(prevAmt);
        }
      }
      return next;
    });
  };

  const handleAmountChange = (catName: string, raw: string) => {
    setInputs((prev) => ({ ...prev, [catName]: sanitizeDecimalInput(raw) }));
  };

  const handleSave = () => {
    const entries: Array<{
      category: string;
      amount: number;
      type: 'DR' | 'CR';
    }> = [];

    if (liveReceived > 0) {
      entries.push({
        category: INCOME_CATEGORY,
        amount: liveReceived,
        type: 'CR',
      });
    }

    for (const cat of spendingCategories) {
      const amount = parseNonNegative(inputs[cat.name]);
      if (amount > 0) {
        entries.push({ category: cat.name, amount, type: 'DR' });
      }
    }

    onSaveMonth(monthKey, entries);

    setJustSaved(true);
    if (savedTimerRef.current !== null) {
      window.clearTimeout(savedTimerRef.current);
    }
    savedTimerRef.current = window.setTimeout(() => {
      setJustSaved(false);
      savedTimerRef.current = null;
    }, 1500);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">Monthly entry</h1>
          <div className="page-title-bar" />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="month"
            aria-label="Select month"
            value={monthKey}
            onChange={(e) => {
              if (e.target.value) setMonthKey(e.target.value);
            }}
            className="input-flat px-3 text-base"
          />
          <button
            type="button"
            onClick={handleCopyFixedBills}
            disabled={!hasPrevFixedBills}
            className="btn-secondary px-4 text-sm disabled:opacity-45 disabled:cursor-not-allowed"
          >
            Copy fixed bills
          </button>
        </div>
      </div>

      {/* Money received */}
      <section className="card-flat p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <label
              htmlFor="monthly-received-input"
              className="block text-base font-semibold text-fg"
            >
              Money received
            </label>
            <p className="text-sm text-fg-muted tabular-nums">
              Last month: {formatINR(prevSavedReceived, { noDecimals: true })}
            </p>
          </div>

          <input
            id="monthly-received-input"
            type="text"
            inputMode="decimal"
            placeholder="0"
            value={receivedInput}
            onChange={(e) =>
              setReceivedInput(sanitizeDecimalInput(e.target.value))
            }
            className="input-flat w-40 sm:w-48 px-3 text-right tabular-nums text-base"
          />
        </div>
      </section>

      {/* Spending categories (compact multi-column grid) */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold text-fg">Spending by category</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {spendingCategories.map((cat) => {
            const lastMonthAmt = prevSavedAmounts[cat.name] ?? 0;
            return (
              <div
                key={cat.id}
                className="card-flat flex items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-fg truncate text-sm sm:text-base">
                    {cat.name}
                  </p>
                  <p className="text-xs sm:text-sm text-fg-muted tabular-nums">
                    Last month: {formatINR(lastMonthAmt, { noDecimals: true })}
                  </p>
                </div>

                <input
                  type="text"
                  inputMode="decimal"
                  aria-label={cat.name}
                  placeholder="0"
                  value={inputs[cat.name] ?? ''}
                  onChange={(e) => handleAmountChange(cat.name, e.target.value)}
                  className="input-flat w-32 shrink-0 px-3 text-right tabular-nums text-base"
                />
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer / Summary & Save bar */}
      <div className="card-flat p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6 sm:gap-8">
          <div>
            <p className="text-xs sm:text-sm text-fg-muted">Received</p>
            <p className="tabular-nums text-xl sm:text-2xl font-bold text-[#3B6FB6]">
              {formatINR(liveReceived, { noDecimals: true })}
            </p>
          </div>
          <div>
            <p className="text-xs sm:text-sm text-fg-muted">Spent</p>
            <p className="tabular-nums text-xl sm:text-2xl font-bold text-primary">
              {formatINR(liveSpent, { noDecimals: true })}
            </p>
          </div>
          <div>
            <p className="text-xs sm:text-sm text-fg-muted">
              {isOverspent ? 'Overspent' : 'Balance'}
            </p>
            <p
              className={`tabular-nums text-xl sm:text-2xl font-bold ${
                isOverspent ? 'text-error' : 'text-fg'
              }`}
            >
              {formatINR(Math.abs(liveBalance), { noDecimals: true })}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="btn-primary px-6 text-base"
        >
          {justSaved ? 'Saved ✓' : 'Save'}
        </button>
      </div>
    </div>
  );
}
