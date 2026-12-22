import {
  CheckCircle2,
  Coins,
  Layers,
  Plus,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  INVESTMENT_BASELINE_TAG,
  INVESTMENT_TAG_PREFIX,
  getTransactionHoldingId,
  isUnassignedInvestmentTransaction,
  type InvestmentHolding,
  type InvestmentKind,
} from '../data/investments';
import type { Transaction } from '../types';
import { formatDateDisplay, formatINR } from '../utils/format';

interface InvestmentsPageProps {
  transactions: Transaction[];
  holdings: InvestmentHolding[];
  onAssignTransaction: (tx: Transaction, holdingId: string | null) => void;
  onAddHolding: (name: string, kind: InvestmentKind, initialInvested: number) => void;
}

const BASELINE_ID = INVESTMENT_BASELINE_TAG.slice(INVESTMENT_TAG_PREFIX.length);

export function InvestmentsPage({
  transactions,
  holdings,
  onAssignTransaction,
  onAddHolding,
}: InvestmentsPageProps) {
  const [selectedMap, setSelectedMap] = useState<Record<string, string>>({});
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<InvestmentKind>('mutual_fund');
  const [newInitial, setNewInitial] = useState('');

  const unassignedTxs = useMemo(
    () =>
      transactions
        .filter(isUnassignedInvestmentTransaction)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [transactions]
  );

  // Sum assigned transaction amounts per holding
  const { addedByHolding, linkedTxsByHolding } = useMemo(() => {
    const sumMap = new Map<string, number>();
    const txMap = new Map<string, Transaction[]>();

    for (const tx of transactions) {
      if (tx.type !== 'DR') continue;
      const holdingId = getTransactionHoldingId(tx);
      if (!holdingId || holdingId === BASELINE_ID) continue;
      sumMap.set(holdingId, (sumMap.get(holdingId) ?? 0) + tx.amount);
      const list = txMap.get(holdingId);
      if (list) list.push(tx);
      else txMap.set(holdingId, [tx]);
    }

    return { addedByHolding: sumMap, linkedTxsByHolding: txMap };
  }, [transactions]);

  const stocks = useMemo(
    () => holdings.filter((h) => h.kind === 'stock'),
    [holdings]
  );
  const mutualFunds = useMemo(
    () => holdings.filter((h) => h.kind === 'mutual_fund'),
    [holdings]
  );
  const licHoldings = useMemo(
    () => holdings.filter((h) => h.kind === 'lic'),
    [holdings]
  );

  const stockTotal = useMemo(
    () =>
      stocks.reduce(
        (sum, h) => sum + h.initialInvested + (addedByHolding.get(h.id) ?? 0),
        0
      ),
    [stocks, addedByHolding]
  );

  const mfTotal = useMemo(
    () =>
      mutualFunds.reduce(
        (sum, h) => sum + h.initialInvested + (addedByHolding.get(h.id) ?? 0),
        0
      ),
    [mutualFunds, addedByHolding]
  );

  const licTotal = useMemo(
    () =>
      licHoldings.reduce(
        (sum, h) => sum + h.initialInvested + (addedByHolding.get(h.id) ?? 0),
        0
      ),
    [licHoldings, addedByHolding]
  );

  const grandTotal = stockTotal + mfTotal + licTotal;

  const handleAssign = (tx: Transaction, value: string) => {
    if (!value) return;
    onAssignTransaction(tx, value);
    setSelectedMap((prev) => {
      const next = { ...prev };
      delete next[tx.id];
      return next;
    });
  };

  const handleCreateHolding = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    const parsedInitial = Number(newInitial);
    onAddHolding(
      trimmed,
      newKind,
      Number.isFinite(parsedInitial) && parsedInitial >= 0 ? parsedInitial : 0
    );
    setNewName('');
    setNewInitial('');
    setAddModalOpen(false);
  };

  const renderHoldingsGroup = (
    title: string,
    icon: typeof Coins,
    items: InvestmentHolding[],
    groupTotal: number
  ) => {
    const Icon = icon;
    return (
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon className="h-4 w-4 text-[#3B82F6]" />
            <h2 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              {title}
            </h2>
            <span className="tabular-nums rounded-full bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#64748B] dark:bg-[#0F1420] dark:text-slate-400">
              {items.length}
            </span>
          </div>
          <span className="tabular-nums text-sm font-bold text-[#0F172A] dark:text-slate-100">
            {formatINR(groupTotal)}
          </span>
        </div>

        <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A3346]">
          {items.map((holding) => {
            const added = addedByHolding.get(holding.id) ?? 0;
            const total = holding.initialInvested + added;
            const linked = linkedTxsByHolding.get(holding.id) ?? [];

            return (
              <div
                key={holding.id}
                className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-[#0F172A] sm:text-[13px] dark:text-slate-100">
                    {holding.name}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#64748B] dark:text-slate-400">
                    <span className="tabular-nums">
                      Base {formatINR(holding.initialInvested)}
                    </span>
                    {added > 0 && (
                      <>
                        <span>•</span>
                        <span className="tabular-nums font-medium text-[#047857] dark:text-emerald-400">
                          +{formatINR(added)} ({linked.length}{' '}
                          {linked.length === 1 ? 'txn' : 'txns'})
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <p className="tabular-nums text-xs font-bold text-[#0F172A] sm:text-sm dark:text-slate-100">
                    {formatINR(total)}
                  </p>
                  <p className="tabular-nums text-[10px] text-[#64748B] dark:text-slate-400">
                    {grandTotal > 0 ? `${((total / grandTotal) * 100).toFixed(1)}%` : '0%'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header action row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
            Portfolio &amp; Investments
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Track your stocks, ETFs, and mutual funds alongside new investment transactions
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-600 sm:min-h-9"
        >
          <Plus className="h-4 w-4" />
          Add stock / fund
        </button>
      </div>

      {/* Summary Cards */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-5 lg:col-span-1 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Total invested
          </p>
          <p className="tabular-nums mt-1.5 text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl dark:text-slate-100">
            {formatINR(grandTotal)}
          </p>
          <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
            Stocks, Mutual Funds &amp; LIC
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Stocks &amp; ETFs
          </p>
          <p className="tabular-nums mt-1.5 text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl dark:text-slate-100">
            {formatINR(stockTotal)}
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
            {grandTotal > 0 ? `${((stockTotal / grandTotal) * 100).toFixed(1)}% of total` : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Mutual Funds
          </p>
          <p className="tabular-nums mt-1.5 text-xl font-bold tracking-tight text-[#047857] sm:text-2xl dark:text-emerald-400">
            {formatINR(mfTotal)}
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
            {grandTotal > 0 ? `${((mfTotal / grandTotal) * 100).toFixed(1)}% of total` : '—'}
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:col-span-1 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            LIC
          </p>
          <p className="tabular-nums mt-1.5 text-xl font-bold tracking-tight text-[#3B82F6] sm:text-2xl dark:text-blue-400">
            {formatINR(licTotal)}
          </p>
          <p className="tabular-nums mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
            {grandTotal > 0 ? `${((licTotal / grandTotal) * 100).toFixed(1)}% of total` : '—'}
          </p>
        </div>
      </section>

      {/* Unassigned Investment Transactions Prompt */}
      {unassignedTxs.length > 0 ? (
        <section className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 sm:p-5 dark:border-[#3B82F6]/40 dark:bg-[#3B82F6]/10">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#3B82F6]" />
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Assign {unassignedTxs.length} investment{' '}
                {unassignedTxs.length === 1 ? 'transaction' : 'transactions'}
              </h3>
              <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-300">
                Which stock or mutual fund did these go into? Or mark as already counted in your starting totals.
              </p>
            </div>
          </div>

          <div className="mt-3.5 space-y-2.5">
            {unassignedTxs.map((tx) => {
              const selectedVal = selectedMap[tx.id] ?? '';
              return (
                <div
                  key={tx.id}
                  className="flex flex-col gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-[#2A3346] dark:bg-[#181F2E]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                      {tx.merchant || tx.description}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[#64748B] dark:text-slate-400">
                      <span>{formatDateDisplay(tx.date)}</span>
                      <span>•</span>
                      <span className="tabular-nums font-semibold text-[#0F172A] dark:text-slate-200">
                        {formatINR(tx.amount)}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                    <select
                      aria-label={`Select stock or fund for ${tx.merchant || tx.description}`}
                      value={selectedVal}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedMap((prev) => ({ ...prev, [tx.id]: val }));
                      }}
                      className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-[#3B82F6] sm:min-h-9 sm:w-64 dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                    >
                      <option value="">Choose stock or mutual fund...</option>
                      <optgroup label="Stocks & ETFs">
                        {stocks.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Mutual Funds">
                        {mutualFunds.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Insurance & LIC">
                        {licHoldings.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Already counted">
                        <option value={BASELINE_ID}>
                          Already included in starting total
                        </option>
                      </optgroup>
                    </select>

                    <button
                      type="button"
                      disabled={!selectedVal}
                      onClick={() => handleAssign(tx, selectedVal)}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-9"
                    >
                      Save
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : (
        <div className="flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-white px-4 py-3 text-xs text-[#64748B] dark:border-[#2A3346] dark:bg-[#181F2E] dark:text-slate-400">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857] dark:text-emerald-400" />
          <span>All investment transactions are assigned to a stock or mutual fund.</span>
        </div>
      )}

      {/* Stocks & Mutual Funds Lists */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
        {renderHoldingsGroup('Stocks & ETFs', TrendingUp, stocks, stockTotal)}
        {renderHoldingsGroup('Mutual Funds', Layers, mutualFunds, mfTotal)}
      </div>

      {/* Separate LIC Section */}
      {renderHoldingsGroup('LIC', ShieldCheck, licHoldings, licTotal)}

      {/* Add Holding Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/70">
          <div className="animate-modal w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-[#2A3346] dark:bg-[#181F2E]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Add stock or mutual fund
              </h3>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#2A3346]/60"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateHolding} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewKind('stock')}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      newKind === 'stock'
                        ? 'border-[#3B82F6] bg-blue-50 text-[#3B82F6] dark:bg-[#3B82F6]/15'
                        : 'border-[#E2E8F0] text-[#64748B] dark:border-[#2A3346] dark:text-slate-400'
                    }`}
                  >
                    Stock / ETF
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewKind('mutual_fund')}
                    className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      newKind === 'mutual_fund'
                        ? 'border-[#3B82F6] bg-blue-50 text-[#3B82F6] dark:bg-[#3B82F6]/15'
                        : 'border-[#E2E8F0] text-[#64748B] dark:border-[#2A3346] dark:text-slate-400'
                    }`}
                  >
                    Mutual Fund
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., NIFTYBEES or HDFC Mid-Cap Opportunities"
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  Already invested amount (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={newInitial}
                  onChange={(e) => setNewInitial(e.target.value)}
                  placeholder="0.00"
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] dark:border-[#2A3346] dark:text-slate-300 dark:hover:bg-[#2A3346]/40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-600"
                >
                  Add holding
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
