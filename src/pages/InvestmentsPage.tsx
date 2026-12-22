import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Edit3,
  History,
  Layers,
  Plus,
  ShieldCheck,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { InvestmentContribution, InvestmentHolding, InvestmentKind } from '../types';
import { formatDateDisplay, formatINR, formatMonthLabel, getTodayISO } from '../utils/format';

interface InvestmentsPageProps {
  investments: InvestmentHolding[];
  onAddInvestment: (name: string, kind: InvestmentKind, amount: number, date?: string) => void;
  onUpdateInvestment: (id: string, name: string, amount: number) => void;
  onDeleteInvestment: (id: string) => void;
  onAddContribution: (holdingId: string, amount: number, date: string) => void;
  onUpdateContribution: (holdingId: string, contribId: string, amount: number, date: string) => void;
  onDeleteContribution: (holdingId: string, contribId: string) => void;
  onSyncToMonth?: (monthKey: string, amount: number) => void;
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

const ALLOCATION_META: Record<InvestmentKind, { label: string; color: string }> = {
  stock: { label: 'Stocks', color: '#B8860B' },
  mutual_fund: { label: 'Mutual Funds', color: '#3E7C4F' },
  lic: { label: 'LIC', color: '#8A6D1F' },
};

export function InvestmentsPage({
  investments,
  onAddInvestment,
  onUpdateInvestment,
  onDeleteInvestment,
  onAddContribution,
  onUpdateContribution,
  onDeleteContribution,
  onSyncToMonth,
}: InvestmentsPageProps) {
  const [activeTab, setActiveTab] = useState<InvestmentKind>('stock');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InvestmentHolding | null>(null);
  const [formName, setFormName] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formDate, setFormDate] = useState(getTodayISO());
  const [syncToMonth, setSyncToMonth] = useState(true);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [contribModal, setContribModal] = useState<{
    holding: InvestmentHolding;
    editing: InvestmentContribution | null;
  } | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribDate, setContribDate] = useState(getTodayISO());

  const { stockTotal, mfTotal, licTotal, grandTotal, tabItems } = useMemo(() => {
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
      grandTotal: stocks + mf + lic,
      tabItems: investments.filter((i) => i.kind === activeTab),
    };
  }, [investments, activeTab]);

  const currentTabMeta = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  const openAddModal = () => {
    setEditingItem(null);
    setFormName('');
    setFormAmount('');
    setFormDate(getTodayISO());
    setSyncToMonth(true);
    setModalOpen(true);
  };

  const openEditModal = (item: InvestmentHolding) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormAmount(String(item.amount));
    setFormDate(item.date ?? '');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formName.trim();
    const parsedAmount = Number(formAmount);
    if (!trimmed || !Number.isFinite(parsedAmount) || parsedAmount < 0) return;

    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(formDate) ? formDate : undefined;

    if (editingItem) {
      onUpdateInvestment(editingItem.id, trimmed, parsedAmount);
    } else {
      onAddInvestment(trimmed, activeTab, parsedAmount, validDate);
      if (syncToMonth && validDate && onSyncToMonth) {
        onSyncToMonth(validDate.slice(0, 7), parsedAmount);
      }
    }
    setModalOpen(false);
  };

  const openContribModal = (holding: InvestmentHolding, editing: InvestmentContribution | null = null) => {
    setContribModal({ holding, editing });
    setContribAmount(editing ? String(editing.amount) : '');
    setContribDate(editing?.date ?? getTodayISO());
  };

  const handleContribSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribModal) return;
    const parsed = Number(contribAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(contribDate) ? contribDate : getTodayISO();
    if (contribModal.editing) {
      onUpdateContribution(contribModal.holding.id, contribModal.editing.id, parsed, date);
    } else {
      onAddContribution(contribModal.holding.id, parsed, date);
    }
    setContribModal(null);
  };

  const sortedContributions = (item: InvestmentHolding) =>
    [...(item.contributions ?? [])].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="w-full space-y-4 sm:space-y-6">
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
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#1C1503] shadow-xs transition hover:bg-[#C9A22E] sm:min-h-9 dark:bg-[#E7C86A] dark:hover:bg-[#F0D78C] dark:text-[#1C1503]"
        >
          <Plus className="h-4 w-4" />
          Add {activeTab === 'stock' ? 'stock' : activeTab === 'mutual_fund' ? 'fund' : 'LIC'}
        </button>
      </div>

      {/* Summary Cards (equal height) */}
      <section className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-3">
        <div className="flex h-full flex-col rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2B261C] dark:bg-[#16140F]">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400">
            <TrendingUp className="h-3.5 w-3.5 text-[#8A6D1F] dark:text-[#E7C86A]" />
            Stocks
          </div>
          <p className="tabular-nums mt-1.5 text-xl font-bold text-[#0F172A] dark:text-slate-100">
            {formatINR(stockTotal)}
          </p>
        </div>

        <div className="flex h-full flex-col rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2B261C] dark:bg-[#16140F]">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400">
            <Layers className="h-3.5 w-3.5 text-[#047857] dark:text-emerald-400" />
            Mutual Funds
          </div>
          <p className="tabular-nums mt-1.5 text-xl font-bold text-[#0F172A] dark:text-slate-100">
            {formatINR(mfTotal)}
          </p>
        </div>

        <div className="flex h-full flex-col rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2B261C] dark:bg-[#16140F]">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#64748B] dark:text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
            LIC Paid (Separate)
          </div>
          <p className="tabular-nums mt-1.5 text-xl font-bold text-[#0F172A] dark:text-slate-100">
            {formatINR(licTotal)}
          </p>
        </div>
      </section>

      {/* Asset Allocation Bar */}
      {grandTotal > 0 && (
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2B261C] dark:bg-[#16140F]">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
              Asset allocation
            </h3>
            <span className="tabular-nums text-[11px] font-medium text-[#64748B] dark:text-slate-400">
              Total {formatINR(grandTotal, { noDecimals: true })}
            </span>
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#F1F5F9] dark:bg-[#0C0B09]">
            {(['stock', 'mutual_fund', 'lic'] as InvestmentKind[]).map((kind) => {
              const total = kind === 'stock' ? stockTotal : kind === 'mutual_fund' ? mfTotal : licTotal;
              const pct = grandTotal > 0 ? (total / grandTotal) * 100 : 0;
              if (pct <= 0) return null;
              return (
                <div
                  key={kind}
                  className="h-full transition-all"
                  style={{ width: `${pct}%`, backgroundColor: ALLOCATION_META[kind].color }}
                  title={`${ALLOCATION_META[kind].label}: ${formatINR(total)} (${Math.round(pct)}%)`}
                />
              );
            })}
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {(['stock', 'mutual_fund', 'lic'] as InvestmentKind[]).map((kind) => {
              const total = kind === 'stock' ? stockTotal : kind === 'mutual_fund' ? mfTotal : licTotal;
              const pct = grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0;
              return (
                <div key={kind} className="flex items-center gap-2 text-xs">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: ALLOCATION_META[kind].color }}
                  />
                  <span className="min-w-0 flex-1 truncate font-medium text-[#475569] dark:text-slate-300">
                    {ALLOCATION_META[kind].label}
                  </span>
                  <span className="tabular-nums shrink-0 font-semibold text-[#0F172A] dark:text-slate-100">
                    {formatINR(total, { noDecimals: true })}
                  </span>
                  <span className="tabular-nums w-9 shrink-0 text-right text-[11px] text-[#64748B] dark:text-slate-400">
                    {pct}%
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Tabs: Stocks, Mutual Funds, LIC */}
      <div
        role="tablist"
        aria-label="Investment tabs"
        className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3 dark:border-[#2B261C]"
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
                  ? 'bg-[#D4AF37] text-[#1C1503] dark:bg-[#E7C86A] dark:text-[#1C1503]'
                  : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#0F172A] dark:border-[#2B261C] dark:bg-[#16140F] dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${
                  isActive
                    ? 'bg-[#1C1503]/15 text-[#1C1503]'
                    : 'bg-[#F8FAFC] text-[#64748B] dark:bg-[#0C0B09] dark:text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Entries List */}
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2B261C] dark:bg-[#16140F]">
        {tabItems.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#64748B] dark:text-slate-400">
            {currentTabMeta.emptyText}
          </p>
        ) : (
          <div className="divide-y divide-[#E2E8F0] dark:divide-[#2B261C]">
            {tabItems.map((item) => {
              const isExpanded = expandedId === item.id;
              const contribs = sortedContributions(item);
              return (
                <div key={item.id}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-2 py-3 first:pt-0">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      aria-expanded={isExpanded}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <History className="h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-slate-400" />
                      <p className="min-w-0 flex-1 truncate text-xs font-semibold text-[#0F172A] sm:text-sm dark:text-slate-100">
                        {item.name}
                      </p>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                      )}
                    </button>

                    <div className="ml-auto flex shrink-0 items-center gap-1.5">
                      <span className="tabular-nums mr-1 text-xs font-bold text-[#0F172A] sm:text-sm dark:text-slate-100">
                        {formatINR(item.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => openContribModal(item)}
                        aria-label={`Add contribution to ${item.name}`}
                        title="Add contribution"
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#C9A22E]/40 bg-[#F5ECD2] text-[#8A6D1F] transition hover:bg-[#EBDFC0] dark:border-[#E7C86A]/40 dark:bg-[#E7C86A]/15 dark:text-[#E7C86A] dark:hover:bg-[#E7C86A]/25 sm:h-9 sm:w-9 sm:min-h-0 sm:min-w-0"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        aria-label={`Edit ${item.name}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] sm:h-9 sm:w-9 sm:min-h-0 sm:min-w-0 dark:border-[#2B261C] dark:text-slate-400 dark:hover:bg-[#2B261C]/60 dark:hover:text-white"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteInvestment(item.id)}
                        aria-label={`Delete ${item.name}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] transition hover:border-red-200 hover:bg-red-50 hover:text-[#B91C1C] sm:h-9 sm:w-9 sm:min-h-0 sm:min-w-0 dark:border-[#2B261C] dark:text-slate-400 dark:hover:border-red-900/60 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mb-3 ml-5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#2B261C] dark:bg-[#0C0B09]">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-[11px] font-semibold tracking-wide text-[#64748B] uppercase dark:text-slate-400">
                          Contribution history
                        </p>
                        <button
                          type="button"
                          onClick={() => openContribModal(item)}
                          className="inline-flex min-h-[40px] items-center gap-1 rounded-lg bg-[#D4AF37] px-2.5 py-1 text-[11px] font-semibold text-[#1C1503] transition hover:bg-[#C9A22E] dark:bg-[#E7C86A] dark:hover:bg-[#F0D78C] dark:text-[#1C1503]"
                        >
                          <Plus className="h-3 w-3" />
                          Add
                        </button>
                      </div>
                      {contribs.length === 0 ? (
                        <p className="py-2 text-[11px] text-[#64748B] dark:text-slate-400">
                          No dated contributions yet. The total above includes all
                          recorded amounts.
                        </p>
                      ) : (
                        <div className="space-y-1">
                          {contribs.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-center justify-between gap-2 rounded-md bg-white px-2.5 py-1.5 text-xs dark:bg-[#16140F]"
                            >
                              <span className="tabular-nums text-[#475569] dark:text-slate-300">
                                {formatDateDisplay(c.date)}
                              </span>
                              <span className="tabular-nums font-semibold text-[#0F172A] dark:text-slate-100">
                                {formatINR(c.amount)}
                              </span>
                              <span className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openContribModal(item, c)}
                                  aria-label={`Edit contribution on ${formatDateDisplay(c.date)}`}
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-md text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] sm:h-8 sm:w-8 dark:text-slate-400 dark:hover:bg-[#2B261C]/60 dark:hover:text-white"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteContribution(item.id, c.id)}
                                  aria-label={`Delete contribution on ${formatDateDisplay(c.date)}`}
                                  className="inline-flex h-10 w-10 items-center justify-center rounded-md text-[#64748B] transition hover:bg-red-50 hover:text-[#B91C1C] sm:h-8 sm:w-8 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add / Edit Holding Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/70">
          <div className="animate-modal w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-[#2B261C] dark:bg-[#16140F]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                {editingItem ? `Edit ${editingItem.name}` : `Add ${currentTabMeta.label}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#2B261C]/60"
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
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] outline-none focus:border-[#C9A22E] dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-100 dark:focus:border-[#E7C86A]"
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
                  className="tabular-nums min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm font-semibold text-[#0F172A] outline-none focus:border-[#C9A22E] dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-100 dark:focus:border-[#E7C86A]"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#475569] dark:text-slate-300">
                  <CalendarDays className="h-3.5 w-3.5 text-[#8A6D1F] dark:text-[#E7C86A]" />
                  Date
                </label>
                <input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] outline-none focus:border-[#C9A22E] dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-100 dark:focus:border-[#E7C86A]"
                />
              </div>

              {!editingItem && /^\d{4}-\d{2}-\d{2}$/.test(formDate) && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs text-[#475569] transition hover:border-[#C9A22E]/50 dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={syncToMonth}
                    onChange={(e) => setSyncToMonth(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#C9A22E] dark:accent-[#E7C86A]"
                  />
                  <span>
                    Also add this amount to{' '}
                    <span className="font-semibold text-[#0F172A] dark:text-slate-100">
                      {formatMonthLabel(formDate.slice(0, 7))}
                    </span>{' '}
                    Investments total
                  </span>
                </label>
              )}

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] dark:border-[#2B261C] dark:text-slate-300 dark:hover:bg-[#2B261C]/40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#D4AF37] px-5 py-2 text-xs font-semibold text-[#1C1503] hover:bg-[#C9A22E] dark:bg-[#E7C86A] dark:hover:bg-[#F0D78C] dark:text-[#1C1503]"
                >
                  {editingItem ? 'Save' : 'Add'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Contribution Add/Edit Modal */}
      {contribModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/70">
          <div className="animate-modal w-full max-w-sm rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-[#2B261C] dark:bg-[#16140F]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                {contribModal.editing ? 'Edit contribution' : 'Add contribution'}
              </h3>
              <button
                type="button"
                onClick={() => setContribModal(null)}
                aria-label="Close modal"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#2B261C]/60"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 truncate text-xs text-[#64748B] dark:text-slate-400">
              {contribModal.holding.name} · current total{' '}
              {formatINR(contribModal.holding.amount)}
            </p>

            <form onSubmit={handleContribSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  Amount (₹)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  required
                  step="0.01"
                  min="0.01"
                  autoFocus
                  value={contribAmount}
                  onChange={(e) => setContribAmount(e.target.value)}
                  className="tabular-nums min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm font-semibold text-[#0F172A] outline-none focus:border-[#C9A22E] dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-100 dark:focus:border-[#E7C86A]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={contribDate}
                  onChange={(e) => setContribDate(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2 text-sm text-[#0F172A] outline-none focus:border-[#C9A22E] dark:border-[#2B261C] dark:bg-[#0C0B09] dark:text-slate-100 dark:focus:border-[#E7C86A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setContribModal(null)}
                  className="min-h-[44px] rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] dark:border-[#2B261C] dark:text-slate-300 dark:hover:bg-[#2B261C]/40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#D4AF37] px-5 py-2 text-xs font-semibold text-[#1C1503] hover:bg-[#C9A22E] dark:bg-[#E7C86A] dark:hover:bg-[#F0D78C] dark:text-[#1C1503]"
                >
                  {contribModal.editing ? 'Save' : 'Add'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
