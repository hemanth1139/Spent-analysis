import {
  ArrowDownLeft,
  ArrowUpRight,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import {
  getCategoryDirection,
  isIncomeCategory,
} from '../data/defaults';
import type { CategoryDef, Transaction, TransactionType } from '../types';
import {
  formatINR,
  formatMonthLabel,
  generateId,
  getTodayISO,
} from '../utils/format';

interface TransactionsPageProps {
  transactions: Transaction[];
  categories: CategoryDef[];
  onSaveTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (txId: string) => void;
}

const TX_TYPE_META: Record<
  TransactionType,
  { label: string; icon: typeof ArrowDownLeft }
> = {
  DR: { label: 'Expense', icon: ArrowUpRight },
  CR: { label: 'Income', icon: ArrowDownLeft },
};

export function TransactionsPage({
  transactions,
  categories,
  onSaveTransaction,
  onDeleteTransaction,
}: TransactionsPageProps) {
  const ledgerTxs = useMemo(
    () => transactions.filter((t) => t.entryKind === 'ledger'),
    [transactions]
  );

  const [type, setType] = useState<TransactionType>('DR');
  const [date, setDate] = useState<string>(getTodayISO());
  const [category, setCategory] = useState<string>('');
  const [amount, setAmount] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [editingId, setEditingId] = useState<string | null>(null);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    categories.forEach((c) => map.set(c.name, c.color));
    return map;
  }, [categories]);

  const typeCategories = useMemo(
    () =>
      categories.filter(
        (c) => !c.hidden && getCategoryDirection(c) === type
      ),
    [categories, type]
  );

  // Keep selected category valid when switching type
  const effectiveCategory = typeCategories.some((c) => c.name === category)
    ? category
    : (typeCategories[0]?.name ?? '');

  const resetForm = () => {
    setEditingId(null);
    setType('DR');
    setDate(getTodayISO());
    setCategory('');
    setAmount('');
    setDescription('');
  };

  const startEdit = (tx: Transaction) => {
    setEditingId(tx.id);
    setType(tx.type);
    setDate(tx.date);
    setCategory(tx.category);
    setAmount(String(tx.amount));
    setDescription(tx.description ?? '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const amt = Number(amount);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amt) || amt <= 0) {
      return;
    }
    if (!effectiveCategory) return;

    const tx: Transaction = {
      id: editingId ?? generateId('tx'),
      date,
      monthKey: date.slice(0, 7),
      amount: amt,
      type,
      category: effectiveCategory,
      description: description.trim() || undefined,
      entryKind: 'ledger',
      createdAt: editingId
        ? (ledgerTxs.find((t) => t.id === editingId)?.createdAt ??
          new Date().toISOString())
        : new Date().toISOString(),
    };
    onSaveTransaction(tx);
    resetForm();
  };

  const grouped = useMemo(() => {
    const sorted = [...ledgerTxs].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    const map = new Map<string, Transaction[]>();
    for (const tx of sorted) {
      const list = map.get(tx.monthKey) ?? [];
      list.push(tx);
      map.set(tx.monthKey, list);
    }
    return Array.from(map.entries());
  }, [ledgerTxs]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let cashback = 0;
    for (const tx of ledgerTxs) {
      if (tx.type === 'CR') {
        income += tx.amount;
        const cat = categories.find((c) => c.name === tx.category);
        if (cat && isIncomeCategory(cat) && tx.category === 'Cashback Earned') {
          cashback += tx.amount;
        }
      } else {
        expense += tx.amount;
      }
    }
    return { income, expense, cashback, balance: income - expense };
  }, [ledgerTxs, categories]);

  return (
    <div className="w-full space-y-4 sm:space-y-6">
      {/* Summary strip */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[#2B261C] bg-[#16140F] p-4">
          <p className="text-xs font-medium text-slate-400">Income</p>
          <p className="tabular-nums mt-1.5 text-lg font-bold text-[#3E7C4F] sm:text-2xl">
            {formatINR(totals.income, { noDecimals: true })}
          </p>
        </div>
        <div className="rounded-xl border border-[#2B261C] bg-[#16140F] p-4">
          <p className="text-xs font-medium text-slate-400">Expenses</p>
          <p className="tabular-nums mt-1.5 text-lg font-bold text-slate-100 sm:text-2xl">
            {formatINR(totals.expense, { noDecimals: true })}
          </p>
        </div>
        <div className="rounded-xl border border-[#2B261C] bg-[#16140F] p-4">
          <p className="text-xs font-medium text-slate-400">Cashback</p>
          <p className="tabular-nums mt-1.5 text-lg font-bold text-[#E7C86A] sm:text-2xl">
            {formatINR(totals.cashback, { noDecimals: true })}
          </p>
        </div>
        <div className="rounded-xl border border-[#2B261C] bg-[#16140F] p-4">
          <p className="text-xs font-medium text-slate-400">Balance</p>
          <p
            className={`tabular-nums mt-1.5 text-lg font-bold sm:text-2xl ${
              totals.balance >= 0 ? 'text-[#3E7C4F]' : 'text-red-400'
            }`}
          >
            {formatINR(Math.abs(totals.balance), { noDecimals: true })}
            {totals.balance < 0 && ' over'}
          </p>
        </div>
      </section>

      {/* Add / Edit form */}
      <section className="rounded-xl border border-[#2B261C] bg-[#16140F] p-4 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">
            {editingId ? 'Edit transaction' : 'Add transaction'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#2B261C] px-2.5 text-[11px] font-semibold text-slate-400 transition hover:text-slate-100"
            >
              <X className="h-3.5 w-3.5" />
              Cancel
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {/* Type toggle */}
          <div className="grid grid-cols-2 gap-2">
            {(['DR', 'CR'] as TransactionType[]).map((t) => {
              const meta = TX_TYPE_META[t];
              const Icon = meta.icon;
              const active = type === t;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setType(t);
                    setCategory('');
                  }}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition ${
                    active
                      ? t === 'CR'
                        ? 'border-[#3E7C4F]/60 bg-[#3E7C4F]/15 text-[#7FB08A]'
                        : 'border-[#E7C86A]/60 bg-[#E7C86A]/15 text-[#E7C86A]'
                      : 'border-[#2B261C] bg-[#0C0B09] text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {meta.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#2B261C] bg-[#0C0B09] px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-[#E7C86A]"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Amount (₹)
              </label>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="tabular-nums min-h-[44px] w-full rounded-xl border border-[#2B261C] bg-[#0C0B09] px-3.5 py-2 text-right text-sm font-semibold text-slate-100 outline-none focus:border-[#E7C86A]"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Category
            </label>
            <select
              required
              value={effectiveCategory}
              onChange={(e) => setCategory(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#2B261C] bg-[#0C0B09] px-3.5 py-2 text-sm text-slate-100 outline-none focus:border-[#E7C86A]"
            >
              {typeCategories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-300">
              Description{' '}
              <span className="font-normal text-slate-500">
                (where the money came from / went)
              </span>
            </label>
            <input
              type="text"
              maxLength={120}
              placeholder="e.g. Swiggy order, salary credit, Amazon purchase"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-[#2B261C] bg-[#0C0B09] px-3.5 py-2 text-sm text-slate-100 outline-none placeholder:text-slate-500 focus:border-[#E7C86A]"
            />
          </div>

          <button
            type="submit"
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#E7C86A] px-5 py-2.5 text-sm font-semibold text-[#1C1503] transition hover:bg-[#F0D78C] sm:w-auto"
          >
            {editingId ? (
              <Pencil className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {editingId ? 'Update transaction' : 'Add transaction'}
          </button>
        </form>
      </section>

      {/* Ledger list grouped by month */}
      <section className="rounded-xl border border-[#2B261C] bg-[#16140F] p-4 sm:p-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-100">
          Entries
          <span className="ml-2 text-[11px] font-medium text-slate-400">
            {ledgerTxs.length} transaction{ledgerTxs.length === 1 ? '' : 's'}
          </span>
        </h2>

        {grouped.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">
            No transactions yet — add your first entry above.
          </p>
        ) : (
          <div className="space-y-5">
            {grouped.map(([monthKey, txs]) => (
              <div key={monthKey}>
                <p className="mb-1.5 text-[11px] font-semibold tracking-wide text-slate-400 uppercase">
                  {formatMonthLabel(monthKey)}
                </p>
                <div className="divide-y divide-[#2B261C]">
                  {txs.map((tx) => {
                    const isIncome = tx.type === 'CR';
                    const catColor =
                      categoryColorMap.get(tx.category) ?? '#8f8574';
                    return (
                      <div
                        key={tx.id}
                        className="flex items-center gap-2.5 py-2.5 first:pt-1"
                      >
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: catColor }}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-slate-100 sm:text-sm">
                            {tx.description || tx.category}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">
                            {tx.date}
                            {tx.description ? ` · ${tx.category}` : ''}
                          </p>
                        </div>
                        <span
                          className={`tabular-nums shrink-0 text-xs font-bold sm:text-sm ${
                            isIncome ? 'text-[#7FB08A]' : 'text-slate-100'
                          }`}
                        >
                          {isIncome ? '+' : '−'}
                          {formatINR(tx.amount, { noDecimals: true })}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => startEdit(tx)}
                            aria-label="Edit transaction"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-[#2B261C]/60 hover:text-slate-100"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx.id)}
                            aria-label="Delete transaction"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-950/40 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
