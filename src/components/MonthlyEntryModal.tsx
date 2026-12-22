import { Calendar, Check, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CategoryDef, Transaction } from '../types';
import { formatINR, getTodayISO } from '../utils/format';

interface MonthlyEntryModalProps {
  open: boolean;
  defaultMonth: string; // 'ALL' or 'YYYY-MM'
  categories: CategoryDef[];
  existingTransactions: Transaction[];
  onClose: () => void;
  onSaveMonth: (
    monthKey: string,
    entries: Array<{ category: string; amount: number; type: 'DR' | 'CR' }>
  ) => void;
}

const INCOME_CATEGORY = 'Income / Credits';

function buildPrefilledAmounts(
  monthKey: string,
  existingTransactions: Transaction[]
): Record<string, string> {
  const prefilled: Record<string, string> = {};
  for (const tx of existingTransactions) {
    if (tx.monthKey !== monthKey) continue;
    if (tx.id.startsWith(`monthly|${monthKey}|`)) {
      prefilled[tx.category] = String(tx.amount);
    }
  }
  return prefilled;
}

function MonthlyEntryForm({
  initialMonth,
  categories,
  existingTransactions,
  onClose,
  onSaveMonth,
}: {
  initialMonth: string;
  categories: CategoryDef[];
  existingTransactions: Transaction[];
  onClose: () => void;
  onSaveMonth: (
    monthKey: string,
    entries: Array<{ category: string; amount: number; type: 'DR' | 'CR' }>
  ) => void;
}) {
  const [monthKey, setMonthKey] = useState<string>(initialMonth);
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    buildPrefilledAmounts(initialMonth, existingTransactions)
  );

  const spendingCategories = useMemo(
    () => categories.filter((c) => c.name !== INCOME_CATEGORY),
    [categories]
  );

  const { totalSpent, totalReceived, leftOver } = useMemo(() => {
    let spent = 0;
    for (const cat of spendingCategories) {
      const val = Number(amounts[cat.name]);
      if (Number.isFinite(val) && val > 0) spent += val;
    }
    const rec = Number(amounts[INCOME_CATEGORY]);
    const received = Number.isFinite(rec) && rec > 0 ? rec : 0;
    return {
      totalSpent: spent,
      totalReceived: received,
      leftOver: received - spent,
    };
  }, [amounts, spendingCategories]);

  const handleMonthChange = (nextMonth: string) => {
    setMonthKey(nextMonth);
    setAmounts(buildPrefilledAmounts(nextMonth, existingTransactions));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}$/.test(monthKey)) return;

    const entries: Array<{ category: string; amount: number; type: 'DR' | 'CR' }> = [];
    const rec = Number(amounts[INCOME_CATEGORY]);
    if (Number.isFinite(rec) && rec > 0) {
      entries.push({ category: INCOME_CATEGORY, amount: rec, type: 'CR' });
    }
    for (const cat of spendingCategories) {
      const val = Number(amounts[cat.name]);
      if (Number.isFinite(val) && val > 0) {
        entries.push({ category: cat.name, amount: val, type: 'DR' });
      }
    }

    onSaveMonth(monthKey, entries);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 dark:bg-black/70">
      <div className="animate-modal flex max-h-[90vh] w-full max-w-lg flex-col rounded-t-2xl border border-[#E2E8F0] bg-white shadow-xl sm:rounded-xl dark:border-[#2A3346] dark:bg-[#181F2E]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4 dark:border-[#2A3346]">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Log monthly spending
            </h3>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
              Enter your total spent in each category for the month
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#2A3346]/60"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          {/* Month + Income */}
          <div className="space-y-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-5 py-3.5 dark:border-[#2A3346] dark:bg-[#0F1420]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-slate-300">
                  <Calendar className="h-3.5 w-3.5 text-[#3B82F6]" />
                  Month
                </label>
                <input
                  type="month"
                  required
                  value={monthKey}
                  onChange={(e) => handleMonthChange(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#181F2E] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#047857] dark:text-emerald-400">
                  Money received (Income, ₹)
                </label>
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
                  className="tabular-nums min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] outline-none focus:border-[#047857] dark:border-[#2A3346] dark:bg-[#181F2E] dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          {/* Scrollable Category Inputs */}
          <div className="flex-1 divide-y divide-[#E2E8F0] overflow-y-auto px-5 py-2 dark:divide-[#2A3346]">
            {spendingCategories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between gap-3 py-2.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: cat.color }}
                  />
                  <span className="truncate text-xs font-medium text-[#0F172A] dark:text-slate-100">
                    {cat.name}
                  </span>
                </div>

                <div className="relative w-32 shrink-0 sm:w-36">
                  <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-medium text-[#64748B]">
                    ₹
                  </span>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    placeholder="0"
                    aria-label={`Amount spent in ${cat.name}`}
                    value={amounts[cat.name] ?? ''}
                    onChange={(e) =>
                      setAmounts((prev) => ({
                        ...prev,
                        [cat.name]: e.target.value,
                      }))
                    }
                    className="tabular-nums min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-3 pl-7 text-right text-xs font-semibold text-[#0F172A] outline-none focus:border-[#3B82F6] focus:bg-white sm:min-h-9 dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100 dark:focus:bg-[#181F2E]"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Footer Summary & Save */}
          <div className="border-t border-[#E2E8F0] bg-white px-5 py-4 dark:border-[#2A3346] dark:bg-[#181F2E]">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[#64748B] dark:text-slate-400">
                Spent:{' '}
                <strong className="tabular-nums text-[#0F172A] dark:text-slate-100">
                  {formatINR(totalSpent, { noDecimals: true })}
                </strong>
              </span>
              {totalReceived > 0 && (
                <span
                  className={`tabular-nums font-semibold ${
                    leftOver >= 0
                      ? 'text-[#047857] dark:text-emerald-400'
                      : 'text-[#B91C1C] dark:text-red-400'
                  }`}
                >
                  {leftOver >= 0
                    ? `Left over: ${formatINR(leftOver, { noDecimals: true })}`
                    : `Overspent by ${formatINR(Math.abs(leftOver), { noDecimals: true })}`}
                </span>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] dark:border-[#2A3346] dark:text-slate-300 dark:hover:bg-[#2A3346]/40"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#3B82F6] px-5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-600"
              >
                <Check className="h-4 w-4" />
                Save month
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function MonthlyEntryModal({
  open,
  defaultMonth,
  categories,
  existingTransactions,
  onClose,
  onSaveMonth,
}: MonthlyEntryModalProps) {
  if (!open) return null;

  const initialMonth = /^\d{4}-\d{2}$/.test(defaultMonth)
    ? defaultMonth
    : getTodayISO().slice(0, 7);

  return (
    <MonthlyEntryForm
      key={initialMonth}
      initialMonth={initialMonth}
      categories={categories}
      existingTransactions={existingTransactions}
      onClose={onClose}
      onSaveMonth={onSaveMonth}
    />
  );
}
