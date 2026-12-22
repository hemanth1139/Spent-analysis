import {
  Edit3,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { InvestmentHolding, InvestmentKind } from '../types';
import { formatINR } from '../utils/format';

interface InvestmentsPageProps {
  investments: InvestmentHolding[];
  onAddInvestment: (name: string, kind: InvestmentKind, amount: number) => void;
  onUpdateInvestment: (id: string, name: string, amount: number) => void;
  onDeleteInvestment: (id: string) => void;
}

const TABS: Array<{
  id: InvestmentKind;
  label: string;
  nameLabel: string;
  amountLabel: string;
  emptyText: string;
}> = [
  {
    id: 'stock',
    label: 'Stocks',
    nameLabel: 'Stock / ETF name',
    amountLabel: 'Price (₹)',
    emptyText: 'No stocks added yet.',
  },
  {
    id: 'mutual_fund',
    label: 'Mutual Funds',
    nameLabel: 'Fund name',
    amountLabel: 'Amount invested (₹)',
    emptyText: 'No mutual funds added yet.',
  },
  {
    id: 'lic',
    label: 'LIC',
    nameLabel: 'Policy name',
    amountLabel: 'Total paid (₹)',
    emptyText: 'No LIC policies added yet.',
  },
];

export function InvestmentsPage({
  investments,
  onAddInvestment,
  onUpdateInvestment,
  onDeleteInvestment,
}: InvestmentsPageProps) {
  const [activeTab, setActiveTab] = useState<InvestmentKind>('stock');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InvestmentHolding | null>(null);
  const [formName, setFormName] = useState('');
  const [formAmount, setFormAmount] = useState('');

  const { stockTotal, mfTotal, licTotal, tabItems } = useMemo(() => {
    let stocks = 0;
    let mf = 0;
    let lic = 0;
    for (const item of investments) {
      if (item.kind === 'stock') stocks += item.amount;
      else if (item.kind === 'mutual_fund') mf += item.amount;
      else lic += item.amount;
    }
    return {
      stockTotal: stocks,
      mfTotal: mf,
      licTotal: lic,
      tabItems: investments.filter((i) => i.kind === activeTab),
    };
  }, [investments, activeTab]);

  const currentTabMeta = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  const openAddModal = () => {
    setEditingItem(null);
    setFormName('');
    setFormAmount('');
    setModalOpen(true);
  };

  const openEditModal = (item: InvestmentHolding) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormAmount(String(item.amount));
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formName.trim();
    const parsedAmount = Number(formAmount);
    if (!trimmed || !Number.isFinite(parsedAmount) || parsedAmount < 0) return;

    if (editingItem) {
      onUpdateInvestment(editingItem.id, trimmed, parsedAmount);
    } else {
      onAddInvestment(trimmed, activeTab, parsedAmount);
    }
    setModalOpen(false);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
            Investments
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Tracked separately from your monthly spending
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#6D28D9] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-[#5B21B6] sm:min-h-9 dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED]"
        >
          <Plus className="h-4 w-4" />
          Add {activeTab === 'stock' ? 'stock' : activeTab === 'mutual_fund' ? 'fund' : 'LIC'}
        </button>
      </div>

      {/* Summary Cards (Stocks + Mutual Funds combined, LIC shown separately) */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400">
            <TrendingUp className="h-3.5 w-3.5 text-[#6D28D9] dark:text-[#8B5CF6]" />
            Stocks
          </div>
          <p className="tabular-nums mt-1.5 text-xl font-bold text-[#0F172A] dark:text-slate-100">
            {formatINR(stockTotal)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400">
            <Layers className="h-3.5 w-3.5 text-[#047857] dark:text-emerald-400" />
            Mutual Funds
          </div>
          <p className="tabular-nums mt-1.5 text-xl font-bold text-[#0F172A] dark:text-slate-100">
            {formatINR(mfTotal)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
            LIC Paid (Separate)
          </div>
          <p className="tabular-nums mt-1.5 text-xl font-bold text-[#0F172A] dark:text-slate-100">
            {formatINR(licTotal)}
          </p>
        </div>
      </section>

      {/* Tabs: Stocks, Mutual Funds, LIC */}
      <div
        role="tablist"
        aria-label="Investment tabs"
        className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3 dark:border-[#2A3346]"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          const count = investments.filter((i) => i.kind === tab.id).length;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition sm:min-h-9 ${
                isActive
                  ? 'bg-[#6D28D9] text-white dark:bg-[#8B5CF6]'
                  : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A] dark:border-[#2A3346] dark:bg-[#181F2E] dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : 'bg-[#F8FAFC] text-[#64748B] dark:bg-[#0F1420] dark:text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Entries List */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
        {tabItems.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#64748B] dark:text-slate-400">
            {currentTabMeta.emptyText}
          </p>
        ) : (
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A3346]">
            {tabItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <p className="min-w-0 flex-1 truncate text-xs font-semibold text-[#0F172A] sm:text-sm dark:text-slate-100">
                  {item.name}
                </p>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="tabular-nums mr-1 text-xs font-bold text-[#0F172A] sm:text-sm dark:text-slate-100">
                    {formatINR(item.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    aria-label={`Edit ${item.name}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] sm:h-9 sm:w-9 sm:min-h-0 sm:min-w-0 dark:border-[#2A3346] dark:text-slate-400 dark:hover:bg-[#2A3346]/60 dark:hover:text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteInvestment(item.id)}
                    aria-label={`Delete ${item.name}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] transition hover:border-red-200 hover:bg-red-50 hover:text-[#B91C1C] sm:h-9 sm:w-9 sm:min-h-0 sm:min-w-0 dark:border-[#2A3346] dark:text-slate-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/70">
          <div className="animate-modal w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-[#2A3346] dark:bg-[#181F2E]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                {editingItem ? `Edit ${editingItem.name}` : `Add ${currentTabMeta.label}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#2A3346]/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  {currentTabMeta.nameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] outline-none focus:border-[#6D28D9] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100 dark:focus:border-[#8B5CF6]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  {currentTabMeta.amountLabel}
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  required
                  step="0.01"
                  min="0"
                  value={formAmount}
                  onChange={(e) => setFormAmount(e.target.value)}
                  className="tabular-nums min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm font-semibold text-[#0F172A] outline-none focus:border-[#6D28D9] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100 dark:focus:border-[#8B5CF6]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] dark:border-[#2A3346] dark:text-slate-300 dark:hover:bg-[#2A3346]/40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#6D28D9] px-5 py-2 text-xs font-semibold text-white hover:bg-[#5B21B6] dark:bg-[#8B5CF6] dark:hover:bg-[#7C3AED]"
                >
                  {editingItem ? 'Save' : 'Add'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
