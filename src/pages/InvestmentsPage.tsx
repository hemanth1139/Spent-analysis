import {
  CalendarClock,
  CheckCircle2,
  Edit3,
  Layers,
  Link2,
  Plus,
  Repeat,
  Search,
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
  type LicFrequency,
  type MutualFundMode,
} from '../data/investments';
import type { Transaction } from '../types';
import { formatDateDisplay, formatINR, getTodayISO } from '../utils/format';

interface InvestmentsPageProps {
  transactions: Transaction[];
  holdings: InvestmentHolding[];
  lastUpdatedAt: string | null;
  onAssignTransaction: (tx: Transaction, holdingId: string | null) => void;
  onUpdateHolding: (holdingId: string, patch: Partial<InvestmentHolding>) => void;
  onAddHolding: (name: string, kind: InvestmentKind, initialInvested: number) => void;
}

type PortfolioTab = 'all' | 'stock' | 'mutual_fund' | 'lic';

const BASELINE_ID = INVESTMENT_BASELINE_TAG.slice(INVESTMENT_TAG_PREFIX.length);

function diffDaysISO(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  return Math.round(
    (Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / (24 * 60 * 60 * 1000)
  );
}

function addMonthsClamped(iso: string, months: number): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const [y, m, d] = iso.split('-').map(Number);
  const totalMonths = y * 12 + (m - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(Math.min(d, maxDay)).padStart(2, '0')}`;
}

function formatUpdatedTimestamp(iso: string | null): string {
  if (!iso) return 'Starting values (not updated yet)';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Starting values';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function InvestmentsPage({
  transactions,
  holdings,
  lastUpdatedAt,
  onAssignTransaction,
  onUpdateHolding,
  onAddHolding,
}: InvestmentsPageProps) {
  const [activeTab, setActiveTab] = useState<PortfolioTab>('all');
  const [selectedMap, setSelectedMap] = useState<Record<string, string>>({});

  // Add new holding modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKind, setNewKind] = useState<InvestmentKind>('mutual_fund');
  const [newInitial, setNewInitial] = useState('');

  // Edit holding modal
  const [editingHolding, setEditingHolding] = useState<InvestmentHolding | null>(null);
  const [editForm, setEditForm] = useState<Partial<InvestmentHolding>>({});

  // Link bank transaction modal
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkSearch, setLinkSearch] = useState('');
  const [linkTargetHoldingId, setLinkTargetHoldingId] = useState<string>('');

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

  // Compute invested & current values for each group
  const metrics = useMemo(() => {
    const stockMetrics = stocks.map((h) => {
      const added = addedByHolding.get(h.id) ?? 0;
      const qty = h.quantity && h.quantity > 0 ? h.quantity : 1;
      const avgBuy =
        h.avgBuyPrice !== undefined && h.avgBuyPrice > 0
          ? h.avgBuyPrice
          : h.initialInvested / qty;
      const invested = h.initialInvested + added;
      const currentPrice =
        h.currentPrice !== undefined && h.currentPrice >= 0 ? h.currentPrice : avgBuy;
      const currentValue =
        h.quantity !== undefined && h.currentPrice !== undefined
          ? qty * currentPrice + added
          : invested;
      const gain = currentValue - invested;
      const gainPct = invested > 0 ? (gain / invested) * 100 : 0;
      return {
        holding: h,
        qty,
        avgBuy,
        currentPrice,
        invested,
        currentValue,
        gain,
        gainPct,
        linkedCount: (linkedTxsByHolding.get(h.id) ?? []).length,
      };
    });

    const mfMetrics = mutualFunds.map((h) => {
      const added = addedByHolding.get(h.id) ?? 0;
      const invested = h.initialInvested + added;
      const baseCurrent =
        h.currentValue !== undefined && h.currentValue >= 0
          ? h.currentValue
          : h.initialInvested;
      const currentValue = baseCurrent + added;
      const gain = currentValue - invested;
      const gainPct = invested > 0 ? (gain / invested) * 100 : 0;
      return {
        holding: h,
        invested,
        currentValue,
        gain,
        gainPct,
        linkedCount: (linkedTxsByHolding.get(h.id) ?? []).length,
      };
    });

    const licMetrics = licHoldings.map((h) => {
      const added = addedByHolding.get(h.id) ?? 0;
      const totalPaid = h.initialInvested + added;
      // For LIC, current value equals totalPaid unless user sets a surrender/fund value
      const currentValue =
        h.currentValue !== undefined && h.currentValue >= 0
          ? h.currentValue + added
          : totalPaid;
      return {
        holding: h,
        totalPaid,
        currentValue,
        linkedCount: (linkedTxsByHolding.get(h.id) ?? []).length,
      };
    });

    const stockInvested = stockMetrics.reduce((s, m) => s + m.invested, 0);
    const stockCurrent = stockMetrics.reduce((s, m) => s + m.currentValue, 0);

    const mfInvested = mfMetrics.reduce((s, m) => s + m.invested, 0);
    const mfCurrent = mfMetrics.reduce((s, m) => s + m.currentValue, 0);

    const licInvested = licMetrics.reduce((s, m) => s + m.totalPaid, 0);
    const licCurrent = licMetrics.reduce((s, m) => s + m.currentValue, 0);

    const totalInvested = stockInvested + mfInvested + licInvested;
    const totalCurrent = stockCurrent + mfCurrent + licCurrent;
    const totalGain = totalCurrent - totalInvested;
    const totalGainPct = totalInvested > 0 ? (totalGain / totalInvested) * 100 : 0;

    return {
      stockMetrics,
      mfMetrics,
      licMetrics,
      stockInvested,
      stockCurrent,
      mfInvested,
      mfCurrent,
      licInvested,
      licCurrent,
      totalInvested,
      totalCurrent,
      totalGain,
      totalGainPct,
    };
  }, [stocks, mutualFunds, licHoldings, addedByHolding, linkedTxsByHolding]);

  // Upcoming payments: SIPs and LIC premiums with Due soon / Overdue badges
  const upcomingPayments = useMemo(() => {
    const today = getTodayISO();
    const list: Array<{
      id: string;
      name: string;
      kindLabel: string;
      amount: number;
      dueDate: string | null;
      isOverdue: boolean;
      isDueSoon: boolean;
    }> = [];

    for (const h of mutualFunds) {
      if (h.investmentMode !== 'SIP' && !h.nextSipDate) continue;
      const linked = [...(linkedTxsByHolding.get(h.id) ?? [])].sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      const dueDate = h.nextSipDate || (linked[0] ? addMonthsClamped(linked[0].date, 1) : null);
      const daysUntil = dueDate ? diffDaysISO(today, dueDate) : null;
      list.push({
        id: h.id,
        name: h.name,
        kindLabel: 'SIP',
        amount: linked[0]?.amount ?? (h.id === 'mf-invesco-smallcap-direct' ? 100 : 0),
        dueDate,
        isOverdue: daysUntil !== null && daysUntil < 0,
        isDueSoon: daysUntil !== null && daysUntil >= 0 && daysUntil <= 7,
      });
    }

    for (const h of licHoldings) {
      const linked = [...(linkedTxsByHolding.get(h.id) ?? [])].sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      const fallbackMatched = transactions
        .filter(
          (tx) =>
            tx.type === 'DR' &&
            /^\d{4}-\d{2}-\d{2}$/.test(tx.date) &&
            /LIC|LIFEINSURANC|LIFE INSURANCE/i.test(`${tx.merchant} ${tx.description}`)
        )
        .sort((a, b) => b.date.localeCompare(a.date))[0];

      const lastPaidDate = linked[0]?.date ?? fallbackMatched?.date;
      const dueDate = h.nextDueDate || (lastPaidDate ? addMonthsClamped(lastPaidDate, 1) : null);
      const daysUntil = dueDate ? diffDaysISO(today, dueDate) : null;

      list.push({
        id: h.id,
        name: h.name,
        kindLabel: `LIC · ${h.frequency ?? 'Monthly'}`,
        amount: h.premium ?? 1514,
        dueDate,
        isOverdue: daysUntil !== null && daysUntil < 0,
        isDueSoon: daysUntil !== null && daysUntil >= 0 && daysUntil <= 7,
      });
    }

    return list.sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return a.name.localeCompare(b.name);
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    });
  }, [mutualFunds, licHoldings, linkedTxsByHolding, transactions]);

  // Bank debits available to link
  const linkableDebits = useMemo(() => {
    const q = linkSearch.trim().toUpperCase();
    return transactions
      .filter((tx) => {
        if (tx.type !== 'DR') return false;
        if (!q) return true;
        return `${tx.merchant} ${tx.description} ${tx.category} ${tx.date}`
          .toUpperCase()
          .includes(q);
      })
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 40);
  }, [transactions, linkSearch]);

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

  const openEditModal = (holding: InvestmentHolding) => {
    setEditingHolding(holding);
    setEditForm({ ...holding });
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHolding) return;
    onUpdateHolding(editingHolding.id, editForm);
    setEditingHolding(null);
  };

  const allocationItems = [
    {
      label: 'Stocks & ETFs',
      amount: metrics.stockCurrent,
      pct:
        metrics.totalCurrent > 0
          ? (metrics.stockCurrent / metrics.totalCurrent) * 100
          : 0,
      color: '#3B82F6',
    },
    {
      label: 'Mutual Funds',
      amount: metrics.mfCurrent,
      pct:
        metrics.totalCurrent > 0
          ? (metrics.mfCurrent / metrics.totalCurrent) * 100
          : 0,
      color: '#10B981',
    },
    {
      label: 'LIC',
      amount: metrics.licCurrent,
      pct:
        metrics.totalCurrent > 0
          ? (metrics.licCurrent / metrics.totalCurrent) * 100
          : 0,
      color: '#F59E0B',
    },
  ];

  const tabs: Array<{ id: PortfolioTab; label: string; count: number }> = [
    { id: 'all', label: 'All', count: holdings.length },
    { id: 'stock', label: 'Stocks', count: stocks.length },
    { id: 'mutual_fund', label: 'Mutual Funds', count: mutualFunds.length },
    { id: 'lic', label: 'LIC', count: licHoldings.length },
  ];

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A] dark:text-slate-100">
            Investments &amp; LIC
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            Last updated: {formatUpdatedTimestamp(lastUpdatedAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLinkTargetHoldingId(holdings[0]?.id ?? '');
              setLinkModalOpen(true);
            }}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-2xs transition hover:bg-[#F8FAFC] sm:min-h-9 dark:border-[#2A3346] dark:bg-[#181F2E] dark:text-slate-100 dark:hover:bg-[#2A3346]/60"
          >
            <Link2 className="h-3.5 w-3.5 text-[#3B82F6]" />
            Link bank debit
          </button>

          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-600 sm:min-h-9"
          >
            <Plus className="h-4 w-4" />
            Add holding
          </button>
        </div>
      </div>

      {/* Summary Cards: Total invested, Current value, Gain/loss ₹ & % */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Total invested
          </p>
          <p className="tabular-nums mt-1.5 text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl dark:text-slate-100">
            {formatINR(metrics.totalInvested)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Current value
          </p>
          <p className="tabular-nums mt-1.5 text-xl font-bold tracking-tight text-[#0F172A] sm:text-2xl dark:text-slate-100">
            {formatINR(metrics.totalCurrent)}
          </p>
        </div>

        <div className="col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 lg:col-span-1 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <p className="text-xs font-medium text-[#64748B] dark:text-slate-400">
            Gain / Loss
          </p>
          <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
            <p
              className={`tabular-nums text-xl font-bold tracking-tight sm:text-2xl ${
                metrics.totalGain >= 0
                  ? 'text-[#047857] dark:text-emerald-400'
                  : 'text-[#B91C1C] dark:text-red-400'
              }`}
            >
              {formatINR(metrics.totalGain, { showSign: metrics.totalGain > 0 })}
            </p>
            <span
              className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                metrics.totalGain >= 0
                  ? 'bg-emerald-50 text-[#047857] dark:bg-emerald-950/50 dark:text-emerald-400'
                  : 'bg-red-50 text-[#B91C1C] dark:bg-red-950/50 dark:text-red-400'
              }`}
            >
              {metrics.totalGain > 0 ? '+' : ''}
              {metrics.totalGainPct.toFixed(2)}%
            </span>
          </div>
        </div>
      </section>

      {/* Unassigned Investment Transactions Prompt */}
      {unassignedTxs.length > 0 && (
        <section className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 sm:p-5 dark:border-[#3B82F6]/40 dark:bg-[#3B82F6]/10">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#3B82F6]" />
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                {unassignedTxs.length} unlinked investment / LIC{' '}
                {unassignedTxs.length === 1 ? 'transaction' : 'transactions'}
              </h3>
              <p className="mt-0.5 text-xs text-[#475569] dark:text-slate-300">
                Pick which stock, mutual fund SIP, or LIC policy each bank debit belongs to.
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
                      aria-label={`Select holding for ${tx.merchant || tx.description}`}
                      value={selectedVal}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSelectedMap((prev) => ({ ...prev, [tx.id]: val }));
                      }}
                      className="min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-[#3B82F6] sm:min-h-9 sm:w-64 dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                    >
                      <option value="">Choose stock, fund, or LIC...</option>
                      <optgroup label="Stocks & ETFs (Stock purchase)">
                        {stocks.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="Mutual Funds (SIP / Lump Sum)">
                        {mutualFunds.map((h) => (
                          <option key={h.id} value={h.id}>
                            {h.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="LIC (Premium)">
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
                      Link
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Allocation Chart + Upcoming Payments */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-6">
        {/* Allocation Chart */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 lg:col-span-7 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
            Allocation
          </h3>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
            How your money is split across Stocks, Mutual Funds, and LIC
          </p>

          {/* Stacked Bar */}
          <div className="mt-4 flex h-3.5 w-full overflow-hidden rounded-full bg-[#F8FAFC] dark:bg-[#0F1420]">
            {allocationItems.map((item) =>
              item.pct > 0 ? (
                <div
                  key={item.label}
                  style={{
                    width: `${item.pct}%`,
                    backgroundColor: item.color,
                  }}
                  title={`${item.label}: ${item.pct.toFixed(1)}%`}
                />
              ) : null
            )}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {allocationItems.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 dark:border-[#2A3346] dark:bg-[#0F1420]"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  <span className="text-xs font-medium text-[#64748B] dark:text-slate-400">
                    {item.label}
                  </span>
                </div>
                <p className="tabular-nums mt-1.5 text-sm font-bold text-[#0F172A] dark:text-slate-100">
                  {formatINR(item.amount)}
                </p>
                <p className="tabular-nums text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                  {item.pct.toFixed(1)}%
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Upcoming Payments (SIPs & LIC premiums) */}
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-5 lg:col-span-5 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <div className="mb-3 flex items-center gap-2">
            <Repeat className="h-4 w-4 text-[#64748B] dark:text-slate-400" />
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
              Upcoming payments
            </h3>
          </div>

          {upcomingPayments.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#64748B] dark:text-slate-400">
              No SIPs or LIC premiums scheduled yet.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A3346]">
              {upcomingPayments.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-xs font-medium text-[#0F172A] dark:text-slate-100">
                        {item.name}
                      </p>
                      <span className="rounded-full bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-medium text-[#475569] ring-1 ring-[#E2E8F0] dark:bg-[#0F1420] dark:text-slate-300 dark:ring-[#2A3346]">
                        {item.kindLabel}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <CalendarClock className="h-3 w-3" />
                        {item.dueDate ? formatDateDisplay(item.dueDate) : 'Set next date'}
                      </span>
                      {item.isOverdue ? (
                        <span className="rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#B91C1C] dark:bg-red-950/50 dark:text-red-400">
                          Overdue
                        </span>
                      ) : item.isDueSoon ? (
                        <span className="rounded-full bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-semibold text-[#B45309] dark:bg-amber-900/40 dark:text-amber-300">
                          Due soon
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <span className="tabular-nums shrink-0 text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                    {item.amount > 0 ? formatINR(item.amount) : '—'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Tabs: All, Stocks, Mutual Funds, LIC */}
      <div
        role="tablist"
        aria-label="Investment categories"
        className="flex flex-wrap gap-2 border-b border-[#E2E8F0] pb-3 dark:border-[#2A3346]"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition sm:min-h-9 ${
                isActive
                  ? 'bg-[#3B82F6] text-white'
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
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Stocks Section */}
      {(activeTab === 'all' || activeTab === 'stock') && (
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-[#3B82F6]" />
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Stocks &amp; ETFs
              </h3>
            </div>
            <span className="tabular-nums text-sm font-bold text-[#0F172A] dark:text-slate-100">
              {formatINR(metrics.stockCurrent)}
            </span>
          </div>

          <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A3346]">
            {metrics.stockMetrics.map((m) => (
              <div
                key={m.holding.id}
                className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <p className="text-xs font-semibold text-[#0F172A] sm:text-sm dark:text-slate-100">
                      {m.holding.name}
                    </p>
                    {m.linkedCount > 0 && (
                      <span className="tabular-nums rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-[#3B82F6] dark:bg-[#3B82F6]/15 dark:text-blue-400">
                        {m.linkedCount} linked
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#64748B] dark:text-slate-400">
                    <span>
                      Qty: <strong className="tabular-nums text-[#0F172A] dark:text-slate-200">{m.qty}</strong>
                    </span>
                    <span>
                      Avg buy: <strong className="tabular-nums text-[#0F172A] dark:text-slate-200">{formatINR(m.avgBuy)}</strong>
                    </span>
                    <span>
                      Current price: <strong className="tabular-nums text-[#0F172A] dark:text-slate-200">{formatINR(m.currentPrice)}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <div className="text-left sm:text-right">
                    <p className="tabular-nums text-xs font-bold text-[#0F172A] sm:text-sm dark:text-slate-100">
                      {formatINR(m.currentValue)}
                    </p>
                    <p
                      className={`tabular-nums text-[11px] font-semibold ${
                        m.gain >= 0
                          ? 'text-[#047857] dark:text-emerald-400'
                          : 'text-[#B91C1C] dark:text-red-400'
                      }`}
                    >
                      {formatINR(m.gain, { showSign: m.gain > 0 })} ({m.gain > 0 ? '+' : ''}
                      {m.gainPct.toFixed(1)}%)
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditModal(m.holding)}
                    aria-label={`Edit ${m.holding.name}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] sm:h-9 sm:w-9 sm:min-h-0 sm:min-w-0 dark:border-[#2A3346] dark:text-slate-400 dark:hover:bg-[#2A3346]/60 dark:hover:text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Mutual Funds Section */}
      {(activeTab === 'all' || activeTab === 'mutual_fund') && (
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#047857] dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Mutual Funds
              </h3>
            </div>
            <span className="tabular-nums text-sm font-bold text-[#0F172A] dark:text-slate-100">
              {formatINR(metrics.mfCurrent)}
            </span>
          </div>

          <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A3346]">
            {metrics.mfMetrics.map((m) => (
              <div
                key={m.holding.id}
                className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold text-[#0F172A] sm:text-sm dark:text-slate-100">
                      {m.holding.name}
                    </p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        m.holding.investmentMode === 'SIP'
                          ? 'bg-blue-50 text-[#3B82F6] dark:bg-[#3B82F6]/15 dark:text-blue-400'
                          : 'bg-[#F8FAFC] text-[#64748B] ring-1 ring-[#E2E8F0] dark:bg-[#0F1420] dark:text-slate-300 dark:ring-[#2A3346]'
                      }`}
                    >
                      {m.holding.investmentMode ?? 'Lump Sum'}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#64748B] dark:text-slate-400">
                    <span>
                      Invested: <strong className="tabular-nums text-[#0F172A] dark:text-slate-200">{formatINR(m.invested)}</strong>
                    </span>
                    <span>
                      Units: <strong className="tabular-nums text-[#0F172A] dark:text-slate-200">{m.holding.units !== undefined ? m.holding.units.toFixed(3) : '—'}</strong>
                    </span>
                    {m.holding.investmentMode === 'SIP' && (
                      <span>
                        Next SIP:{' '}
                        <strong className="text-[#0F172A] dark:text-slate-200">
                          {m.holding.nextSipDate ? formatDateDisplay(m.holding.nextSipDate) : 'Not set'}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 sm:justify-end">
                  <div className="text-left sm:text-right">
                    <p className="tabular-nums text-xs font-bold text-[#0F172A] sm:text-sm dark:text-slate-100">
                      {formatINR(m.currentValue)}
                    </p>
                    <p
                      className={`tabular-nums text-[11px] font-semibold ${
                        m.gain >= 0
                          ? 'text-[#047857] dark:text-emerald-400'
                          : 'text-[#B91C1C] dark:text-red-400'
                      }`}
                    >
                      {formatINR(m.gain, { showSign: m.gain > 0 })} ({m.gain > 0 ? '+' : ''}
                      {m.gainPct.toFixed(1)}%)
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openEditModal(m.holding)}
                    aria-label={`Edit ${m.holding.name}`}
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-[#E2E8F0] text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] sm:h-9 sm:w-9 sm:min-h-0 sm:min-w-0 dark:border-[#2A3346] dark:text-slate-400 dark:hover:bg-[#2A3346]/60 dark:hover:text-white"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* LIC Section */}
      {(activeTab === 'all' || activeTab === 'lic') && (
        <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 sm:p-6 dark:border-[#2A3346] dark:bg-[#181F2E]">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-amber-500" />
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                LIC Policies
              </h3>
            </div>
            <span className="tabular-nums text-sm font-bold text-[#0F172A] dark:text-slate-100">
              {formatINR(metrics.licInvested)}
            </span>
          </div>

          <div className="divide-y divide-[#E2E8F0] dark:divide-[#2A3346]">
            {metrics.licMetrics.map((m) => (
              <div
                key={m.holding.id}
                className="flex flex-col gap-3 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-xs font-semibold text-[#0F172A] sm:text-sm dark:text-slate-100">
                      {m.holding.name}
                    </p>
                    <span className="rounded-full bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#64748B] ring-1 ring-[#E2E8F0] dark:bg-[#0F1420] dark:text-slate-300 dark:ring-[#2A3346]">
                      Policy #{m.holding.policyNumber || 'Not set'}
                    </span>
                  </div>

                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] text-[#64748B] sm:grid-cols-3 dark:text-slate-400">
                    <span>
                      Premium:{' '}
                      <strong className="tabular-nums text-[#0F172A] dark:text-slate-200">
                        {formatINR(m.holding.premium ?? 1514)} / {m.holding.frequency ?? 'Monthly'}
                      </strong>
                    </span>
                    <span>
                      Next due:{' '}
                      <strong className="text-[#0F172A] dark:text-slate-200">
                        {m.holding.nextDueDate ? formatDateDisplay(m.holding.nextDueDate) : 'Auto from statement'}
                      </strong>
                    </span>
                    <span>
                      Total paid:{' '}
                      <strong className="tabular-nums text-[#0F172A] dark:text-slate-200">
                        {formatINR(m.totalPaid)}
                      </strong>
                    </span>
                    <span>
                      Sum assured:{' '}
                      <strong className="tabular-nums text-[#0F172A] dark:text-slate-200">
                        {m.holding.sumAssured ? formatINR(m.holding.sumAssured) : 'Not set'}
                      </strong>
                    </span>
                    <span>
                      Maturity:{' '}
                      <strong className="text-[#0F172A] dark:text-slate-200">
                        {m.holding.maturityDate ? formatDateDisplay(m.holding.maturityDate) : 'Not set'}
                      </strong>
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openEditModal(m.holding)}
                  aria-label={`Edit ${m.holding.name}`}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 self-start rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#0F172A] sm:min-h-9 dark:border-[#2A3346] dark:text-slate-400 dark:hover:bg-[#2A3346]/60 dark:hover:text-white"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Link Bank Debit Modal */}
      {linkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/70">
          <div className="animate-modal flex max-h-[85vh] w-full max-w-lg flex-col rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-[#2A3346] dark:bg-[#181F2E]">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                  Link bank transaction
                </h3>
                <p className="mt-0.5 text-xs text-[#64748B] dark:text-slate-400">
                  Pick an imported debit and mark it as a SIP, stock purchase, or LIC premium.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLinkModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#2A3346]/60"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  1. Link to which stock, SIP, or LIC policy?
                </label>
                <select
                  value={linkTargetHoldingId}
                  onChange={(e) => setLinkTargetHoldingId(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-medium text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                >
                  <optgroup label="Stocks & ETFs (Stock purchase)">
                    {stocks.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="Mutual Funds (SIP / Lump Sum)">
                    {mutualFunds.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="LIC (Premium)">
                    {licHoldings.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#64748B]" />
                <input
                  type="text"
                  value={linkSearch}
                  onChange={(e) => setLinkSearch(e.target.value)}
                  placeholder="2. Search imported debits (e.g., ZERODHA, LIC, 100)..."
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-3 pl-9 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                />
              </div>
            </div>

            <div className="mt-3 flex-1 divide-y divide-[#E2E8F0] overflow-y-auto dark:divide-[#2A3346]">
              {linkableDebits.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#64748B] dark:text-slate-400">
                  No matching debit transactions found.
                </p>
              ) : (
                linkableDebits.map((tx) => {
                  const currentHoldingId = getTransactionHoldingId(tx);
                  const currentHolding = holdings.find((h) => h.id === currentHoldingId);
                  return (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-[#0F172A] dark:text-slate-100">
                          {tx.merchant || tx.description}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[#64748B] dark:text-slate-400">
                          <span>{formatDateDisplay(tx.date)}</span>
                          <span>•</span>
                          <span className="tabular-nums font-semibold text-[#0F172A] dark:text-slate-200">
                            {formatINR(tx.amount)}
                          </span>
                          {currentHolding && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-[#047857] dark:bg-emerald-950/40 dark:text-emerald-400">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              {currentHolding.name}
                            </span>
                          )}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={!linkTargetHoldingId}
                        onClick={() => {
                          onAssignTransaction(tx, linkTargetHoldingId);
                          setLinkModalOpen(false);
                        }}
                        className="min-h-[44px] shrink-0 rounded-xl bg-[#3B82F6] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-600 sm:min-h-8"
                      >
                        {currentHolding ? 'Relink' : 'Link'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Holding Modal */}
      {editingHolding && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/70">
          <div className="animate-modal w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-[#2A3346] dark:bg-[#181F2E]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Edit {editingHolding.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingHolding(null)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-[#2A3346]/60"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5">
              {editingHolding.kind === 'stock' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Quantity
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        min="0"
                        value={editForm.quantity ?? ''}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, quantity: Number(e.target.value) }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Avg buy price (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editForm.avgBuyPrice ?? ''}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, avgBuyPrice: Number(e.target.value) }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                      Current price (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={editForm.currentPrice ?? ''}
                      onChange={(e) =>
                        setEditForm((f) => ({ ...f, currentPrice: Number(e.target.value) }))
                      }
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                    />
                  </div>
                </>
              )}

              {editingHolding.kind === 'mutual_fund' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Mode
                      </label>
                      <select
                        value={editForm.investmentMode ?? 'Lump Sum'}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            investmentMode: e.target.value as MutualFundMode,
                          }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      >
                        <option value="SIP">SIP</option>
                        <option value="Lump Sum">Lump Sum</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Units
                      </label>
                      <input
                        type="number"
                        step="0.0001"
                        min="0"
                        value={editForm.units ?? ''}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            units: e.target.value ? Number(e.target.value) : undefined,
                          }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Current value (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editForm.currentValue ?? ''}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, currentValue: Number(e.target.value) }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Next SIP date
                      </label>
                      <input
                        type="date"
                        value={editForm.nextSipDate ?? ''}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            nextSipDate: e.target.value || undefined,
                          }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      />
                    </div>
                  </div>
                </>
              )}

              {editingHolding.kind === 'lic' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Policy name
                      </label>
                      <input
                        type="text"
                        value={editForm.name ?? ''}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, name: e.target.value }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Policy number
                      </label>
                      <input
                        type="text"
                        value={editForm.policyNumber ?? ''}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, policyNumber: e.target.value }))
                        }
                        placeholder="e.g., 712345678"
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Premium (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={editForm.premium ?? ''}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, premium: Number(e.target.value) }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Frequency
                      </label>
                      <select
                        value={editForm.frequency ?? 'Monthly'}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            frequency: e.target.value as LicFrequency,
                          }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      >
                        <option value="Monthly">Monthly</option>
                        <option value="Quarterly">Quarterly</option>
                        <option value="Half-Yearly">Half-Yearly</option>
                        <option value="Yearly">Yearly</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Next due date
                      </label>
                      <input
                        type="date"
                        value={editForm.nextDueDate ?? ''}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            nextDueDate: e.target.value || undefined,
                          }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                        Maturity date
                      </label>
                      <input
                        type="date"
                        value={editForm.maturityDate ?? ''}
                        onChange={(e) =>
                          setEditForm((f) => ({
                            ...f,
                            maturityDate: e.target.value || undefined,
                          }))
                        }
                        className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                      Sum assured (₹)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      value={editForm.sumAssured ?? ''}
                      onChange={(e) =>
                        setEditForm((f) => ({
                          ...f,
                          sumAssured: e.target.value ? Number(e.target.value) : undefined,
                        }))
                      }
                      className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                    />
                  </div>
                </>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingHolding(null)}
                  className="min-h-[44px] rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-semibold text-[#475569] hover:bg-[#F8FAFC] dark:border-[#2A3346] dark:text-slate-300 dark:hover:bg-[#2A3346]/40"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] rounded-xl bg-[#3B82F6] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-600"
                >
                  Save changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Holding Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/70">
          <div className="animate-modal w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl dark:border-[#2A3346] dark:bg-[#181F2E]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-slate-100">
                Add stock, fund, or LIC policy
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
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'stock', label: 'Stock / ETF' },
                      { id: 'mutual_fund', label: 'Mutual Fund' },
                      { id: 'lic', label: 'LIC' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setNewKind(opt.id)}
                      className={`min-h-[44px] rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                        newKind === opt.id
                          ? 'border-[#3B82F6] bg-blue-50 text-[#3B82F6] dark:bg-[#3B82F6]/15'
                          : 'border-[#E2E8F0] text-[#64748B] dark:border-[#2A3346] dark:text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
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
                  placeholder="e.g., NIFTYBEES or HDFC Mid-Cap"
                  className="min-h-[44px] w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#0F172A] outline-none focus:border-[#3B82F6] dark:border-[#2A3346] dark:bg-[#0F1420] dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[#475569] dark:text-slate-300">
                  Already invested / paid amount (₹)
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
