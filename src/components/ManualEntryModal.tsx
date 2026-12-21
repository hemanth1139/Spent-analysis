import { Plus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { UNCATEGORIZED_CATEGORY } from '../data/defaults';
import type { CategoryDef, PaymentMode, Transaction, TransactionType } from '../types';
import { getTodayISO } from '../utils/format';

interface ManualEntryModalProps {
  open: boolean;
  editingTransaction: Transaction | null;
  categories: CategoryDef[];
  onClose: () => void;
  onSave: (data: {
    id?: string;
    date: string;
    description: string;
    amount: number;
    type: TransactionType;
    category: string;
    paymentMode: PaymentMode;
    notes: string;
  }) => void;
  onAddCategory: (name: string) => CategoryDef | null;
}

const PAYMENT_MODES: PaymentMode[] = ['Cash', 'Other Bank', 'UPI', 'Card'];

export function ManualEntryModal(props: ManualEntryModalProps) {
  if (!props.open) return null;
  const formKey = props.editingTransaction?.id ?? 'new-entry';
  return <ManualEntryModalInner key={formKey} {...props} />;
}

function ManualEntryModalInner({
  editingTransaction,
  categories,
  onClose,
  onSave,
  onAddCategory,
}: ManualEntryModalProps) {
  const [date, setDate] = useState(editingTransaction?.date ?? getTodayISO());
  const [description, setDescription] = useState(editingTransaction?.description ?? '');
  const [amount, setAmount] = useState(
    editingTransaction ? editingTransaction.amount.toString() : ''
  );
  const [type, setType] = useState<TransactionType>(editingTransaction?.type ?? 'DR');
  const [category, setCategory] = useState(
    editingTransaction?.category ??
      categories.find((c) => c.name === 'Groceries & Essentials')?.name ??
      categories[0]?.name ??
      UNCATEGORIZED_CATEGORY
  );
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(
    editingTransaction?.paymentMode ?? 'Cash'
  );
  const [notes, setNotes] = useState(editingTransaction?.notes ?? '');
  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [error, setError] = useState('');

  const handleCreateCategory = () => {
    const trimmed = newCatName.trim();
    if (!trimmed) return;
    const created = onAddCategory(trimmed);
    if (created) {
      setCategory(created.name);
      setNewCatName('');
      setShowNewCat(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanedDesc = description.trim();
    const parsedAmount = Number.parseFloat(amount.replace(/,/g, ''));

    if (!date) {
      setError('Please select a date.');
      return;
    }
    if (!cleanedDesc) {
      setError('Please enter a merchant or description.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid positive amount.');
      return;
    }

    onSave({
      id: editingTransaction?.id,
      date,
      description: cleanedDesc,
      amount: parsedAmount,
      type,
      category,
      paymentMode,
      notes: notes.trim(),
    });
    onClose();
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-4 dark:bg-black/70"
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-entry-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet sm:animate-modal max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border-t border-[#E2E8F0] bg-white shadow-2xl sm:rounded-2xl sm:border dark:border-slate-700 dark:bg-[#1E293B]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 sm:hidden">
          <span className="h-1.5 w-10 rounded-full bg-slate-200 dark:bg-slate-600" />
        </div>
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5 sm:px-6 sm:py-4 dark:border-slate-700/80">
          <div>
            <h2
              id="manual-entry-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {editingTransaction ? 'Edit Manual Transaction' : 'Add Manual Transaction'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Track cash spends or off-bank expenses alongside your Kotak imports.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-[#B91C1C] dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Type Toggle */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300">
              Transaction Type
            </label>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setType('DR')}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  type === 'DR'
                    ? 'bg-[#B91C1C] text-white shadow-xs dark:bg-red-600'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Debit (Expense)
              </button>
              <button
                type="button"
                onClick={() => setType('CR')}
                className={`rounded-lg py-2 text-sm font-semibold transition ${
                  type === 'CR'
                    ? 'bg-[#047857] text-white shadow-xs dark:bg-emerald-600'
                    : 'text-[#64748B] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                Credit (Income)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="manual-date"
                className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Date
              </label>
              <input
                id="manual-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 sm:py-2 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <div>
              <label
                htmlFor="manual-amount"
                className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Amount (₹)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm font-medium text-slate-400">
                  ₹
                </span>
                <input
                  id="manual-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  className="tabular-nums w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-7 text-base text-slate-900 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 sm:py-2 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="manual-desc"
              className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Merchant / Description
            </label>
            <input
              id="manual-desc"
              type="text"
              placeholder="e.g., Local Vegetable Market, Auto Rickshaw, Tea Shop"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 sm:py-2 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="manual-category"
                  className="text-xs font-medium text-slate-600 dark:text-slate-300"
                >
                  Category
                </label>
                <button
                  type="button"
                  onClick={() => setShowNewCat((v) => !v)}
                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#2563EB] hover:text-blue-700 dark:text-blue-400"
                >
                  <Plus className="h-3 w-3" />
                  New
                </button>
              </div>
              <select
                id="manual-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 sm:py-2 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.name}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="manual-mode"
                className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Payment Mode
              </label>
              <select
                id="manual-mode"
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-base text-slate-900 outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/15 sm:py-2 sm:text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {PAYMENT_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {showNewCat && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <input
                type="text"
                placeholder="New category name..."
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleCreateCategory();
                  }
                }}
                className="flex-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-emerald-800 dark:bg-slate-900 dark:text-slate-100"
                autoFocus
              />
              <button
                type="button"
                onClick={handleCreateCategory}
                className="rounded-lg bg-[#047857] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 dark:hover:bg-emerald-500"
              >
                Add
              </button>
            </div>
          )}

          <div>
            <label
              htmlFor="manual-notes"
              className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Notes <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="manual-notes"
              rows={2}
              placeholder="Add any extra context, tags, or split details..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#2563EB] px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
            >
              {editingTransaction ? 'Save Changes' : 'Add Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
