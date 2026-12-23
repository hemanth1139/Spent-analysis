import { useEffect, useMemo, useRef, useState } from 'react';
import { getCategoryDirection, INCOME_CATEGORY } from '../data/defaults';
import type { CategoryDef, Transaction } from '../types';
import {
  formatINR,
  getPreviousMonthKey,
  getTodayISO,
} from '../utils/format';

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

        <input
          type="month"
          aria-label="Select month"
          value={monthKey}
          onChange={(e) => {
            if (e.target.value) setMonthKey(e.target.value);
          }}
          className="input-flat px-3 text-base"
        />
      </div>

      {/* Desktop: Sticky side column (Money received + Totals + Save) beside 2-column category grid */}
      <div className="flex flex-col gap-6 min-[1200px]:flex-row min-[1200px]:items-start">
        <aside className="space-y-4 min-[1200px]:w-[360px] min-[1200px]:shrink-0 min-[1200px]:sticky min-[1200px]:top-24">
          {/* Money received */}
          <section className="card-flat p-5 space-y-3">
            <div>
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
              className="input-flat w-full px-3 text-right tabular-nums text-base"
            />
          </section>

          {/* Totals & Save */}
          <section className="card-flat p-5 space-y-4">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-fg-muted">Received</span>
                <span className="tabular-nums text-lg font-bold text-[#3B6FB6]">
                  {formatINR(liveReceived, { noDecimals: true })}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm text-fg-muted">Spent</span>
                <span className="tabular-nums text-lg font-bold text-primary">
                  {formatINR(liveSpent, { noDecimals: true })}
                </span>
              </div>

              <div className="flex items-baseline justify-between gap-3 border-t border-border pt-3">
                <span className="text-sm font-medium text-fg-muted">
                  {isOverspent ? 'Overspent' : 'Balance'}
                </span>
                <span
                  className={`tabular-nums text-2xl font-bold ${
                    isOverspent ? 'text-error' : 'text-fg'
                  }`}
                >
                  {formatINR(Math.abs(liveBalance), { noDecimals: true })}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={handleSave}
              className="btn-primary w-full px-6 text-base"
            >
              {justSaved ? 'Saved ✓' : 'Save'}
            </button>
          </section>
        </aside>

        {/* Spending categories (2-column grid on tablets/desktop, 1 column on mobile) */}
        <section className="flex-1 min-w-0 space-y-3">
          <h2 className="text-base font-semibold text-fg">
            Spending by category
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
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
                    className="input-flat w-32 sm:w-36 shrink-0 px-3 text-right tabular-nums text-base"
                  />
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
