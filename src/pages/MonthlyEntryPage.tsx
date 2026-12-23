import { Check } from 'lucide-react';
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

const CATEGORY_GROUPS: Array<{ title: string; names: string[] }> = [
  {
    title: 'Essentials & Bills',
    names: [
      'Groceries',
      'Mobile & Internet',
      'Transportation & Travel',
      'Pharmacy & Healthcare',
      'Education & College',
      'Other Bills',
    ],
  },
  {
    title: 'Lifestyle & Shopping',
    names: [
      'Food & Dining',
      'Entertainment & Subscriptions',
      'Online Shopping',
      'Personal Care',
    ],
  },
  {
    title: 'Savings & Family',
    names: ['Investments', 'LIC', 'Family & Friends'],
  },
];

function groupSpendingCategories(
  spendingCategories: CategoryDef[]
): Array<{ title: string; categories: CategoryDef[] }> {
  const byName = new Map(spendingCategories.map((c) => [c.name, c]));
  const assigned = new Set<string>();
  const groups: Array<{ title: string; categories: CategoryDef[] }> = [];

  for (const def of CATEGORY_GROUPS) {
    const matched: CategoryDef[] = [];
    for (const name of def.names) {
      const cat = byName.get(name);
      if (cat) {
        matched.push(cat);
        assigned.add(name);
      }
    }
    if (matched.length > 0) {
      groups.push({ title: def.title, categories: matched });
    }
  }

  const remaining = spendingCategories.filter((c) => !assigned.has(c.name));
  if (remaining.length > 0) {
    groups.push({ title: 'Other', categories: remaining });
  }

  return groups;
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

  const groupedCategories = useMemo(
    () => groupSpendingCategories(spendingCategories),
    [spendingCategories]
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
    <div className="space-y-6 pb-24 md:pb-0">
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

      {/* Desktop: Sticky side column (Money received + Totals + Save) beside grouped category inputs */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <aside className="space-y-4 lg:w-[340px] lg:shrink-0 lg:sticky lg:top-6">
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

            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-fg-muted select-none">
                ₹
              </span>
              <input
                id="monthly-received-input"
                type="text"
                inputMode="decimal"
                placeholder="0"
                value={receivedInput}
                onChange={(e) =>
                  setReceivedInput(sanitizeDecimalInput(e.target.value))
                }
                className="input-flat w-full pl-7 pr-3 text-right tabular-nums text-base"
              />
            </div>
          </section>

          {/* Totals & Save (hidden on < md; shown in sticky bottom bar on mobile) */}
          <section className="card-flat hidden md:block p-5 space-y-4">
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
              className="btn-primary inline-flex w-full items-center justify-center gap-1.5 px-6 text-base"
            >
              {justSaved ? (
                <>
                  <span>Saved</span>
                  <Check className="h-4 w-4 animate-check-pop" strokeWidth={2.5} />
                </>
              ) : (
                'Save'
              )}
            </button>
          </section>
        </aside>

        {/* Spending categories (grouped; 2-column grid on tablets/desktop, 1 column on mobile) */}
        <section className="flex-1 min-w-0 space-y-5">
          <h2 className="text-base font-semibold text-fg">
            Spending by category
          </h2>

          {groupedCategories.map((group) => (
            <div key={group.title} className="space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-fg-muted">
                {group.title}
              </h3>

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                {group.categories.map((cat) => {
                  const lastMonthAmt = prevSavedAmounts[cat.name] ?? 0;
                  return (
                    <div
                      key={cat.id}
                      className="card-flat flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1 flex flex-wrap items-baseline gap-x-2">
                        <p className="font-semibold text-fg truncate text-sm sm:text-base">
                          {cat.name}
                        </p>
                        <p className="text-xs text-fg-muted tabular-nums">
                          Last month:{' '}
                          {formatINR(lastMonthAmt, { noDecimals: true })}
                        </p>
                      </div>

                      <div className="relative w-32 sm:w-36 shrink-0">
                        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-fg-muted select-none">
                          ₹
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={cat.name}
                          placeholder="0"
                          value={inputs[cat.name] ?? ''}
                          onChange={(e) =>
                            handleAmountChange(cat.name, e.target.value)
                          }
                          className="input-flat w-full pl-7 pr-3 text-right tabular-nums text-base"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      </div>

      {/* Mobile sticky bottom save bar */}
      <div className="md:hidden fixed inset-x-0 bottom-[64px] z-20 border-t border-border bg-surface/95 backdrop-blur-md px-4 py-2.5 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-fg-muted">
            {isOverspent ? 'Overspent' : 'Balance'}
          </p>
          <p
            className={`tabular-nums text-lg font-bold leading-tight ${
              isOverspent ? 'text-error' : 'text-fg'
            }`}
          >
            {formatINR(Math.abs(liveBalance), { noDecimals: true })}
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="btn-primary inline-flex shrink-0 items-center justify-center gap-1.5 px-6 text-sm"
        >
          {justSaved ? (
            <>
              <span>Saved</span>
              <Check className="h-4 w-4 animate-check-pop" strokeWidth={2.5} />
            </>
          ) : (
            'Save'
          )}
        </button>
      </div>
    </div>
  );
}
