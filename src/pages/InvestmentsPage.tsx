import { Edit3, MoreVertical, Plus, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { CountUpNumber } from '../components/ui/CountUpNumber';
import type { InvestmentHolding, InvestmentKind } from '../types';
import { formatINR, getTodayISO } from '../utils/format';

interface InvestmentsPageProps {
  investments: InvestmentHolding[];
  onAddInvestment: (
    name: string,
    kind: InvestmentKind,
    amount: number,
    date?: string,
    extra?: Partial<Pick<InvestmentHolding, 'nextDueDate' | 'frequency' | 'currentValue'>>
  ) => void;
  onUpdateInvestment: (
    id: string,
    name: string,
    amount: number,
    extra?: Partial<Pick<InvestmentHolding, 'nextDueDate' | 'frequency' | 'currentValue'>>
  ) => void;
  onDeleteInvestment: (id: string) => void;
  onAddContribution: (holdingId: string, amount: number, date: string, note?: string) => void;
  onUpdateContribution?: (
    holdingId: string,
    contribId: string,
    amount: number,
    date: string,
    note?: string
  ) => void;
  onDeleteContribution?: (holdingId: string, contribId: string) => void;
  onSyncToMonth?: (monthKey: string, amount: number) => void;
  onSaveHolding?: (holding: InvestmentHolding) => void;
}

type ActiveInvestmentKind = 'stock' | 'mutual_fund';

const KIND_LABELS: Record<ActiveInvestmentKind, string> = {
  stock: 'Stock',
  mutual_fund: 'Mutual fund',
};

const ALLOCATION_ROWS: Array<{
  kind: ActiveInvestmentKind;
  label: string;
  barOpacityClass: string;
}> = [
  { kind: 'stock', label: 'Stocks', barOpacityClass: 'opacity-100' },
  { kind: 'mutual_fund', label: 'Mutual funds', barOpacityClass: 'opacity-75' },
];

function getItemAddedThisMonth(item: InvestmentHolding, currentMonthKey: string): number {
  let itemMonthAdded = 0;
  const contribs = item.contributions ?? [];

  for (const c of contribs) {
    if (c.date.startsWith(currentMonthKey)) {
      itemMonthAdded += c.amount;
    }
  }

  if (item.date?.startsWith(currentMonthKey)) {
    const contribSum = contribs.reduce((sum, c) => sum + c.amount, 0);
    const baseAmount = Math.max(0, item.amount - contribSum);
    itemMonthAdded += baseAmount;
  }

  return itemMonthAdded;
}

export function InvestmentsPage({
  investments,
  onAddInvestment,
  onUpdateInvestment,
  onDeleteInvestment,
  onAddContribution,
  onSyncToMonth,
}: InvestmentsPageProps) {
  const [activeKind, setActiveKind] = useState<ActiveInvestmentKind>('stock');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'new' | 'existing'>('new');
  const [editingItem, setEditingItem] = useState<InvestmentHolding | null>(null);

  const [selectedHoldingId, setSelectedHoldingId] = useState('');
  const [formName, setFormName] = useState('');
  const [formKind, setFormKind] = useState<ActiveInvestmentKind>('stock');
  const [formAmount, setFormAmount] = useState('');
  const [formDate, setFormDate] = useState(getTodayISO());
  const [recentAddedId, setRecentAddedId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const prevIdsRef = useRef<Set<string>>(new Set(investments.map((i) => i.id)));

  useEffect(() => {
    const prevIds = prevIdsRef.current;
    const newlyAdded = investments.find((i) => !prevIds.has(i.id));
    prevIdsRef.current = new Set(investments.map((i) => i.id));
    if (!newlyAdded) return;
    setRecentAddedId(newlyAdded.id);
    const id = window.setTimeout(() => {
      setRecentAddedId((cur) => (cur === newlyAdded.id ? null : cur));
    }, 1200);
    return () => window.clearTimeout(id);
  }, [investments]);

  const handleAnimatedDelete = (id: string) => {
    setDeletingId(id);
    window.setTimeout(() => {
      onDeleteInvestment(id);
      setDeletingId((cur) => (cur === id ? null : cur));
    }, 200);
  };

  const todayISO = getTodayISO();
  const currentMonthKey = todayISO.slice(0, 7);

  const {
    stockTotal,
    mfTotal,
    grandTotal,
    addedThisMonth,
    monthAddedById,
    sortedInvestments,
    countsByKind,
    activeTypeCount,
  } = useMemo(() => {
    let stocks = 0;
    let mf = 0;
    let stockCount = 0;
    let mfCount = 0;
    let monthTotal = 0;
    const byId: Record<string, number> = {};
    const visibleInvestments = investments.filter(
      (item) => item.kind === 'stock' || item.kind === 'mutual_fund'
    );

    for (const item of visibleInvestments) {
      if (item.kind === 'stock') {
        stocks += item.amount;
        stockCount += 1;
      } else {
        mf += item.amount;
        mfCount += 1;
      }

      const itemMonth = getItemAddedThisMonth(item, currentMonthKey);
      byId[item.id] = itemMonth;
      monthTotal += itemMonth;
    }

    const sorted = [...visibleInvestments].sort((a, b) => b.amount - a.amount);
    const typeCount = (stockCount > 0 ? 1 : 0) + (mfCount > 0 ? 1 : 0);

    return {
      stockTotal: stocks,
      mfTotal: mf,
      grandTotal: stocks + mf,
      addedThisMonth: monthTotal,
      monthAddedById: byId,
      sortedInvestments: sorted,
      countsByKind: {
        stock: stockCount,
        mutual_fund: mfCount,
      } as Record<ActiveInvestmentKind, number>,
      activeTypeCount: typeCount,
    };
  }, [investments, currentMonthKey]);

  const openAddModal = () => {
    setEditingItem(null);
    setModalMode('new');
    setSelectedHoldingId(sortedInvestments[0]?.id ?? '');
    setFormName('');
    setFormKind('stock');
    setFormAmount('');
    setFormDate(getTodayISO());
    setModalOpen(true);
  };

  const openEditModal = (item: InvestmentHolding) => {
    setEditingItem(item);
    setModalMode('new');
    setFormName(item.name);
    setFormKind(item.kind === 'mutual_fund' ? 'mutual_fund' : 'stock');
    setFormAmount(String(item.amount));
    setFormDate(item.date ?? '');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingItem(null);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(formAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      if (!editingItem || !Number.isFinite(parsedAmount) || parsedAmount < 0) {
        return;
      }
    }

    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(formDate) ? formDate : getTodayISO();

    if (!editingItem && modalMode === 'existing') {
      if (!selectedHoldingId || parsedAmount <= 0) return;
      onAddContribution(selectedHoldingId, parsedAmount, validDate);
      setRecentAddedId(selectedHoldingId);
      window.setTimeout(() => {
        setRecentAddedId((cur) => (cur === selectedHoldingId ? null : cur));
      }, 1200);
      closeModal();
      return;
    }

    const trimmedName = formName.trim();
    if (!trimmedName) return;

    if (editingItem) {
      onUpdateInvestment(editingItem.id, trimmedName, parsedAmount);
    } else {
      onAddInvestment(trimmedName, formKind, parsedAmount, validDate);
      if (onSyncToMonth) {
        onSyncToMonth(validDate.slice(0, 7), parsedAmount);
      }
    }

    closeModal();
  };

  const totalsByKind: Record<ActiveInvestmentKind, number> = {
    stock: stockTotal,
    mutual_fund: mfTotal,
  };

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="page-title">Investments</h1>
          <div className="page-title-bar" />
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="btn-primary inline-flex items-center gap-2 px-4 text-sm"
        >
          <Plus className="h-4 w-4" />
          Add investment
        </button>
      </header>

      {/* Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <div className="card-flat p-4 sm:p-5 lg:p-6">
          <p className="text-sm font-medium text-fg-muted">Total invested</p>
          <p className="mt-2 text-[21px] sm:text-2xl lg:text-[40px] font-bold leading-tight text-invest">
            <CountUpNumber value={grandTotal} durationMs={600} />
          </p>
        </div>

        <div className="card-flat p-4 sm:p-5 lg:p-6">
          <p className="text-sm font-medium text-fg-muted">Added this month</p>
          <p className="mt-2 text-[21px] sm:text-2xl lg:text-[40px] font-bold leading-tight text-fg">
            <CountUpNumber value={addedThisMonth} durationMs={600} />
          </p>
        </div>

        <div className="card-flat col-span-2 lg:col-span-1 p-4 sm:p-5 lg:p-6">
          <p className="text-sm font-medium text-fg-muted">Active holdings</p>
          <p className="mt-2 text-[21px] sm:text-2xl lg:text-[40px] font-bold leading-tight tabular-nums text-fg">
            {investments.length} {investments.length === 1 ? 'asset' : 'assets'}
          </p>
          <p className="mt-1 text-xs text-fg-muted">
            across {activeTypeCount} {activeTypeCount === 1 ? 'type' : 'types'}
          </p>
        </div>
      </section>

      {/* Main Grid: Merged Holdings Card (8 cols) + Allocation Bars (4 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Merged Holdings Card */}
        {(() => {
          const items = sortedInvestments.filter((h) => h.kind === activeKind);
          const sectionTotal = totalsByKind[activeKind];
          const sectionTitle = activeKind === 'stock' ? 'Stocks' : 'Mutual funds';

          return (
            <section className="card-flat overflow-hidden lg:col-span-8">
              <div className="border-b border-border px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-3">
                <div
                  role="tablist"
                  aria-label="Investment type"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {(
                    [
                      { kind: 'stock', label: 'Stocks' },
                      { kind: 'mutual_fund', label: 'Mutual funds' },
                    ] as const
                  ).map((tab) => {
                    const isActive = activeKind === tab.kind;
                    const count = countsByKind[tab.kind];
                    return (
                      <button
                        key={tab.kind}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => {
                          setActiveKind(tab.kind);
                          setOpenMenuId(null);
                        }}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition-colors duration-150 ${
                          isActive
                            ? 'bg-primary text-white'
                            : 'bg-bg text-fg-muted hover:text-fg'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span
                          className={`tabular-nums rounded-md px-1.5 py-0.5 text-xs ${
                            isActive ? 'bg-white/20 text-white' : 'bg-surface text-fg-muted'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <span className="ml-auto tabular-nums text-invest font-bold text-base sm:text-lg">
                  {formatINR(sectionTotal, { noDecimals: true })}
                </span>
              </div>

              {items.length === 0 ? (
                <div className="p-8 text-center">
                  <p className="text-sm text-fg-muted">
                    No {sectionTitle.toLowerCase()} added yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFormKind(activeKind);
                      openAddModal();
                    }}
                    className="btn-primary mt-4 inline-flex items-center gap-2 px-4 text-sm"
                  >
                    <Plus className="h-4 w-4" />
                    Add investment
                  </button>
                </div>
              ) : (
                <>
                  {/* Mobile (< 640px) compact list */}
                  <div className="sm:hidden divide-y divide-border">
                    {items.map((item, idx) => {
                      const monthAmount = monthAddedById[item.id] ?? 0;
                      const isMenuOpen = openMenuId === item.id;
                      const openUpward = idx === items.length - 1;

                      return (
                        <div
                          key={item.id}
                          className={`flex items-center justify-between gap-3 px-4 py-3 transition-all duration-200 ${
                            recentAddedId === item.id ? 'animate-row-highlight' : ''
                          } ${deletingId === item.id ? 'opacity-0 -translate-x-2' : ''}`}
                        >
                          <div className="min-w-0 flex-1">
                            <span className="block font-medium text-sm text-fg truncate">
                              {item.name}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div className="text-right">
                              <p className="tabular-nums text-sm font-semibold text-fg">
                                {formatINR(item.amount, { noDecimals: true })}
                              </p>
                              <p className="tabular-nums text-xs text-fg-muted">
                                {monthAmount > 0
                                  ? `${formatINR(monthAmount, { noDecimals: true })} this mo`
                                  : '—'}
                              </p>
                            </div>

                            <div className="relative">
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMenuId(isMenuOpen ? null : item.id)
                                }
                                aria-label={`Actions for ${item.name}`}
                                aria-expanded={isMenuOpen}
                                aria-haspopup="menu"
                                className="inline-flex min-h-[40px] min-w-[36px] items-center justify-center rounded-lg text-fg-muted hover:bg-bg hover:text-fg"
                              >
                                <MoreVertical className="h-4 w-4" />
                              </button>

                              {isMenuOpen && (
                                <>
                                  <div
                                    className="fixed inset-0 z-10"
                                    onClick={() => setOpenMenuId(null)}
                                    aria-hidden="true"
                                  />
                                  <div
                                    role="menu"
                                    className={`absolute right-0 z-20 w-36 rounded-lg border border-border bg-surface py-1 shadow-lg ${
                                      openUpward ? 'bottom-full mb-1' : 'top-full mt-1'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        openEditModal(item);
                                      }}
                                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-fg hover:bg-bg"
                                    >
                                      <Edit3 className="h-3.5 w-3.5 text-fg-muted" />
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        setOpenMenuId(null);
                                        handleAnimatedDelete(item.id);
                                      }}
                                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm font-medium text-error hover:bg-error/10"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                      Delete
                                    </button>
                                  </div>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop/Laptop (>= 640px) 4-column table */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-border bg-bg/60 text-xs font-semibold text-fg-muted">
                          <th className="px-4 py-3 sm:px-6">Name</th>
                          <th className="px-4 py-3 text-right">This month</th>
                          <th className="px-4 py-3 text-right">Total</th>
                          <th className="px-4 py-3 text-right sm:px-6">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {items.map((item) => {
                          const monthAmount = monthAddedById[item.id] ?? 0;

                          return (
                            <tr
                              key={item.id}
                              className={`transition-all duration-200 hover:bg-bg/40 ${
                                recentAddedId === item.id ? 'animate-row-highlight' : ''
                              } ${deletingId === item.id ? 'opacity-0 -translate-x-2' : ''}`}
                            >
                              <td className="px-4 py-3.5 sm:px-6">
                                <span className="font-medium text-fg">
                                  {item.name}
                                </span>
                              </td>
                              <td className="tabular-nums px-4 py-3.5 text-right text-fg">
                                {monthAmount > 0
                                  ? formatINR(monthAmount, { noDecimals: true })
                                  : '—'}
                              </td>
                              <td className="tabular-nums px-4 py-3.5 text-right font-semibold text-fg">
                                {formatINR(item.amount, { noDecimals: true })}
                              </td>
                              <td className="px-4 py-2 text-right sm:px-6">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    aria-label={`Edit ${item.name}`}
                                    className="btn-secondary inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2.5"
                                  >
                                    <Edit3 className="h-4 w-4 text-fg-muted" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAnimatedDelete(item.id)}
                                    aria-label={`Delete ${item.name}`}
                                    className="btn-secondary inline-flex min-h-[44px] min-w-[44px] items-center justify-center px-2.5 hover:border-error/40 hover:text-error"
                                  >
                                    <Trash2 className="h-4 w-4 text-fg-muted" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </section>
          );
        })()}

        {/* Allocation Bars by Type (4 cols) */}
        <section className="card-flat p-5 sm:p-6 lg:col-span-4">
          <h2 className="text-base font-semibold text-fg">Allocation by type</h2>
          <div className="mt-4 space-y-4">
            {ALLOCATION_ROWS.map((row) => {
              const amount = totalsByKind[row.kind];
              const pct = grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0;
              const widthPct = grandTotal > 0 ? (amount / grandTotal) * 100 : 0;

              return (
                <div key={row.kind} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium text-fg">{row.label}</span>
                    <span className="tabular-nums text-fg-muted">
                      <span className="font-semibold text-fg">
                        {formatINR(amount, { noDecimals: true })}
                      </span>{' '}
                      ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-bg">
                    <div
                      className={`bar-grow h-full rounded-full bg-invest ${row.barOpacityClass}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Add / Edit Investment Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-fg/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="investment-modal-title"
        >
          <div className="card-flat w-full max-w-md p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 id="investment-modal-title" className="text-lg font-bold text-fg">
                {editingItem ? 'Edit investment' : 'Add investment'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                aria-label="Close modal"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-fg-muted hover:bg-bg hover:text-fg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {!editingItem && sortedInvestments.length > 0 && (
              <div
                role="tablist"
                aria-label="Investment entry mode"
                className="mt-4 grid grid-cols-2 gap-2 rounded-lg border border-border bg-bg p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={modalMode === 'new'}
                  onClick={() => setModalMode('new')}
                  className={`min-h-[40px] rounded-md px-3 text-sm font-semibold transition-colors ${
                    modalMode === 'new'
                      ? 'bg-surface text-fg'
                      : 'text-fg-muted hover:text-fg'
                  }`}
                >
                  New investment
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={modalMode === 'existing'}
                  onClick={() => {
                    setModalMode('existing');
                    if (!selectedHoldingId && sortedInvestments[0]) {
                      setSelectedHoldingId(sortedInvestments[0].id);
                    }
                  }}
                  className={`min-h-[40px] rounded-md px-3 text-sm font-semibold transition-colors ${
                    modalMode === 'existing'
                      ? 'bg-surface text-fg'
                      : 'text-fg-muted hover:text-fg'
                  }`}
                >
                  Add to existing
                </button>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {!editingItem && modalMode === 'existing' ? (
                <>
                  <div>
                    <label
                      htmlFor="existing-holding-select"
                      className="block text-sm font-medium text-fg"
                    >
                      Holding
                    </label>
                    <select
                      id="existing-holding-select"
                      value={selectedHoldingId}
                      onChange={(e) => setSelectedHoldingId(e.target.value)}
                      className="input-flat mt-1.5 w-full px-3 text-sm"
                    >
                      {sortedInvestments.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} ({KIND_LABELS[item.kind === 'mutual_fund' ? 'mutual_fund' : 'stock']})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="contrib-amount-input"
                      className="block text-sm font-medium text-fg"
                    >
                      Amount (₹)
                    </label>
                    <input
                      id="contrib-amount-input"
                      type="number"
                      inputMode="decimal"
                      min="1"
                      step="any"
                      required
                      placeholder="0"
                      value={formAmount}
                      onChange={(e) => setFormAmount(e.target.value)}
                      className="input-flat tabular-nums mt-1.5 w-full px-3 text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="contrib-date-input"
                      className="block text-sm font-medium text-fg"
                    >
                      Date
                    </label>
                    <input
                      id="contrib-date-input"
                      type="date"
                      required
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      className="input-flat mt-1.5 w-full px-3 text-sm"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label htmlFor="inv-name-input" className="block text-sm font-medium text-fg">
                      Name
                    </label>
                    <input
                      id="inv-name-input"
                      type="text"
                      required
                      placeholder="e.g. Nifty 50 Index Fund"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      className="input-flat mt-1.5 w-full px-3 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="inv-kind-select" className="block text-sm font-medium text-fg">
                      Type
                    </label>
                    <select
                      id="inv-kind-select"
                      value={formKind}
                      disabled={Boolean(editingItem)}
                      onChange={(e) => setFormKind(e.target.value as ActiveInvestmentKind)}
                      className="input-flat mt-1.5 w-full px-3 text-sm disabled:opacity-60"
                    >
                      <option value="stock">Stock</option>
                      <option value="mutual_fund">Mutual fund</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="inv-amount-input"
                      className="block text-sm font-medium text-fg"
                    >
                      Amount (₹)
                    </label>
                    <input
                      id="inv-amount-input"
                      type="number"
                      inputMode="decimal"
                      min={editingItem ? '0' : '1'}
                      step="any"
                      required
                      placeholder="0"
                      value={formAmount}
                      onChange={(e) => setFormAmount(e.target.value)}
                      className="input-flat tabular-nums mt-1.5 w-full px-3 text-sm"
                    />
                  </div>

                  {!editingItem && (
                    <div>
                      <label htmlFor="inv-date-input" className="block text-sm font-medium text-fg">
                        Date
                      </label>
                      <input
                        id="inv-date-input"
                        type="date"
                        required
                        value={formDate}
                        onChange={(e) => setFormDate(e.target.value)}
                        className="input-flat mt-1.5 w-full px-3 text-sm"
                      />
                    </div>
                  )}
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button type="button" onClick={closeModal} className="btn-secondary px-4 text-sm">
                  Cancel
                </button>
                <button type="submit" className="btn-primary px-4 text-sm">
                  {editingItem ? 'Save changes' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
