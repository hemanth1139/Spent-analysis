import {
  ArrowUpDown,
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
import { AnimatedNumber } from '../components/ui/AnimatedNumber';
import { SpotlightCard } from '../components/ui/SpotlightCard';
import type { InvestmentContribution, InvestmentHolding, InvestmentKind } from '../types';
import { formatDateDisplay, formatINR, formatMonthLabel, getTodayISO } from '../utils/format';

type SortMode = 'value' | 'alpha' | 'recent';

const SORT_LABELS: Record<SortMode, string> = {
  value: 'Highest',
  alpha: 'A–Z',
  recent: 'Recent',
};

const SORT_ORDER: SortMode[] = ['value', 'alpha', 'recent'];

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
  onUpdateContribution: (
    holdingId: string,
    contribId: string,
    amount: number,
    date: string,
    note?: string
  ) => void;
  onDeleteContribution: (holdingId: string, contribId: string) => void;
  onSyncToMonth?: (monthKey: string, amount: number) => void;
  onSaveHolding?: (holding: InvestmentHolding) => void;
}

const TABS: Array<{
  id: InvestmentKind;
  label: string;
  addLabel: string;
  nameLabel: string;
  amountLabel: string;
  emptyText: string;
}> = [
  {
    id: 'stock',
    label: 'Stocks',
    addLabel: 'Add stock',
    nameLabel: 'Stock / ETF name',
    amountLabel: 'Amount invested (₹)',
    emptyText: 'No stocks added yet.',
  },
  {
    id: 'mutual_fund',
    label: 'Mutual Funds',
    addLabel: 'Add fund',
    nameLabel: 'Fund name',
    amountLabel: 'Amount invested (₹)',
    emptyText: 'No mutual funds added yet.',
  },
  {
    id: 'lic',
    label: 'LIC',
    addLabel: 'Add LIC policy',
    nameLabel: 'Policy name',
    amountLabel: 'Total paid (₹)',
    emptyText: 'No LIC policies added yet.',
  },
];

const ALLOCATION_META: Record<
  InvestmentKind,
  { label: string; bgClass: string; textClass: string; glowVar: string }
> = {
  stock: {
    label: 'Stocks',
    bgClass: 'bg-stocks',
    textClass: 'text-stocks',
    glowVar: 'var(--bar-glow-stocks)',
  },
  mutual_fund: {
    label: 'Mutual Funds',
    bgClass: 'bg-mf',
    textClass: 'text-mf',
    glowVar: 'var(--bar-glow-mf)',
  },
  lic: {
    label: 'LIC Paid',
    bgClass: 'bg-lic',
    textClass: 'text-lic',
    glowVar: 'var(--bar-glow-lic)',
  },
};

const FREQUENCY_LABELS: Record<'monthly' | 'quarterly' | 'annual', string> = {
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annual: 'Annual',
};

function getLastUpdatedKey(item: InvestmentHolding): string {
  let latest = item.date ?? item.createdAt?.slice(0, 10) ?? '';
  for (const c of item.contributions ?? []) {
    if (c.date > latest) latest = c.date;
  }
  return latest;
}

function getLicStatus(
  item: InvestmentHolding,
  todayISO: string
): { label: string; badgeClass: string } | null {
  if (item.kind !== 'lic') return null;
  const currentYear = todayISO.slice(0, 4);
  const paidThisYear =
    Boolean(item.date?.startsWith(currentYear)) ||
    (item.contributions ?? []).some((c) => c.date.startsWith(currentYear));

  if (item.nextDueDate && /^\d{4}-\d{2}-\d{2}$/.test(item.nextDueDate)) {
    const [ty, tm, td] = todayISO.split('-').map(Number);
    const [dy, dm, dd] = item.nextDueDate.split('-').map(Number);
    const todayMs = Date.UTC(ty, tm - 1, td);
    const dueMs = Date.UTC(dy, dm - 1, dd);
    const diffDays = Math.round((dueMs - todayMs) / 86400000);

    if (diffDays < 0) {
      return { label: 'Overdue', badgeClass: 'bg-expense/12 text-expense' };
    }
    if (diffDays === 0) {
      return { label: 'Due today', badgeClass: 'bg-cashback/15 text-cashback' };
    }
    if (diffDays <= 30) {
      return { label: `Due in ${diffDays}d`, badgeClass: 'bg-cashback/15 text-cashback' };
    }
    if (paidThisYear) {
      return { label: `Paid for ${currentYear}`, badgeClass: 'bg-income/12 text-income' };
    }
    return { label: `Due in ${diffDays}d`, badgeClass: 'bg-surface-elevated text-fg-muted' };
  }

  if (paidThisYear) {
    return { label: `Paid for ${currentYear}`, badgeClass: 'bg-income/12 text-income' };
  }
  return null;
}

export function InvestmentsPage({
  investments,
  onAddInvestment,
  onUpdateInvestment,
  onDeleteInvestment,
  onAddContribution,
  onUpdateContribution,
  onDeleteContribution,
  onSyncToMonth,
  onSaveHolding,
}: InvestmentsPageProps) {
  const [activeTab, setActiveTab] = useState<InvestmentKind>('stock');
  const [sortMode, setSortMode] = useState<SortMode>('value');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InvestmentHolding | null>(null);
  const [formName, setFormName] = useState('');
  const [formAmount, setFormAmount] = useState('');
  const [formDate, setFormDate] = useState(getTodayISO());
  const [formNextDueDate, setFormNextDueDate] = useState('');
  const [formFrequency, setFormFrequency] = useState<'monthly' | 'quarterly' | 'annual'>('annual');
  const [syncToMonth, setSyncToMonth] = useState(true);

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [currentValueDrafts, setCurrentValueDrafts] = useState<Record<string, string>>({});
  const [localOverrides, setLocalOverrides] = useState<
    Record<string, Partial<Pick<InvestmentHolding, 'currentValue' | 'nextDueDate' | 'frequency'>>>
  >({});

  const [contribModal, setContribModal] = useState<{
    holding: InvestmentHolding;
    editing: InvestmentContribution | null;
  } | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribDate, setContribDate] = useState(getTodayISO());
  const [contribNote, setContribNote] = useState('');

  const todayISO = getTodayISO();
  const currentMonthKey = todayISO.slice(0, 7);

  const mergedInvestments = useMemo(
    () =>
      investments.map((item) => {
        const ov = localOverrides[item.id];
        return ov ? { ...item, ...ov } : item;
      }),
    [investments, localOverrides]
  );

  const {
    stockTotal,
    mfTotal,
    licTotal,
    grandTotal,
    addedThisMonth,
    fundedThisMonthIds,
    tabItems,
  } = useMemo(() => {
    let stocks = 0;
    let mf = 0;
    let lic = 0;
    let monthAdded = 0;
    const fundedSet = new Set<string>();

    for (const item of mergedInvestments) {
      if (item.kind === 'stock') stocks += item.amount;
      else if (item.kind === 'mutual_fund') mf += item.amount;
      else lic += item.amount;

      let itemMonthAdded = 0;
      const contribs = item.contributions ?? [];
      for (const c of contribs) {
        if (c.date.startsWith(currentMonthKey)) {
          itemMonthAdded += c.amount;
        }
      }
      if (item.date?.startsWith(currentMonthKey)) {
        const contribSum = contribs.reduce((s, c) => s + c.amount, 0);
        const baseAmount = Math.max(0, item.amount - contribSum);
        itemMonthAdded += baseAmount;
      }

      if (itemMonthAdded > 0) {
        monthAdded += itemMonthAdded;
        fundedSet.add(item.id);
      }
    }

    const filtered = mergedInvestments.filter((i) => i.kind === activeTab);
    const sorted = [...filtered].sort((a, b) => {
      if (sortMode === 'alpha') {
        return a.name.localeCompare(b.name);
      }
      if (sortMode === 'recent') {
        const cmp = getLastUpdatedKey(b).localeCompare(getLastUpdatedKey(a));
        if (cmp !== 0) return cmp;
      }
      return b.amount - a.amount;
    });

    return {
      stockTotal: stocks,
      mfTotal: mf,
      licTotal: lic,
      grandTotal: stocks + mf + lic,
      addedThisMonth: monthAdded,
      fundedThisMonthIds: fundedSet,
      tabItems: sorted,
    };
  }, [mergedInvestments, activeTab, sortMode, currentMonthKey]);

  const currentTabMeta = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  const cycleSortMode = () => {
    const idx = SORT_ORDER.indexOf(sortMode);
    setSortMode(SORT_ORDER[(idx + 1) % SORT_ORDER.length]);
  };

  const openAddModal = () => {
    setEditingItem(null);
    setFormName('');
    setFormAmount('');
    setFormDate(getTodayISO());
    setFormNextDueDate('');
    setFormFrequency('annual');
    setSyncToMonth(true);
    setModalOpen(true);
  };

  const openEditModal = (item: InvestmentHolding) => {
    setEditingItem(item);
    setFormName(item.name);
    setFormAmount(String(item.amount));
    setFormDate(item.date ?? '');
    setFormNextDueDate(item.nextDueDate ?? '');
    setFormFrequency(item.frequency ?? 'annual');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formName.trim();
    const parsedAmount = Number(formAmount);
    if (!trimmed || !Number.isFinite(parsedAmount) || parsedAmount < 0) return;

    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(formDate) ? formDate : undefined;
    const isLic = (editingItem?.kind ?? activeTab) === 'lic';
    const validDueDate =
      isLic && /^\d{4}-\d{2}-\d{2}$/.test(formNextDueDate) ? formNextDueDate : undefined;
    const extra = isLic
      ? { nextDueDate: validDueDate, frequency: formFrequency }
      : undefined;

    if (editingItem) {
      onUpdateInvestment(editingItem.id, trimmed, parsedAmount, extra);
      if (isLic) {
        const updated: InvestmentHolding = {
          ...editingItem,
          name: trimmed,
          amount: parsedAmount,
          nextDueDate: validDueDate,
          frequency: formFrequency,
        };
        if (onSaveHolding) {
          onSaveHolding(updated);
        } else {
          setLocalOverrides((prev) => ({
            ...prev,
            [editingItem.id]: {
              ...prev[editingItem.id],
              nextDueDate: validDueDate,
              frequency: formFrequency,
            },
          }));
        }
      }
    } else {
      onAddInvestment(trimmed, activeTab, parsedAmount, validDate, extra);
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
    setContribNote(editing?.note ?? '');
  };

  const handleContribSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contribModal) return;
    const parsed = Number(contribAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(contribDate) ? contribDate : getTodayISO();
    const note = contribNote.trim() || undefined;

    if (contribModal.editing) {
      onUpdateContribution(contribModal.holding.id, contribModal.editing.id, parsed, date, note);
    } else {
      onAddContribution(contribModal.holding.id, parsed, date, note);
    }
    setContribModal(null);
  };

  const handleSaveCurrentValue = (item: InvestmentHolding, rawValue: string) => {
    const trimmed = rawValue.trim();
    const nextValue = trimmed === '' ? undefined : Number(trimmed);
    if (nextValue !== undefined && (!Number.isFinite(nextValue) || nextValue < 0)) return;

    const updated: InvestmentHolding = {
      ...item,
      currentValue: nextValue,
    };

    if (onSaveHolding) {
      onSaveHolding(updated);
    } else {
      setLocalOverrides((prev) => ({
        ...prev,
        [item.id]: {
          ...prev[item.id],
          currentValue: nextValue,
        },
      }));
    }
  };

  const sortedContributions = (item: InvestmentHolding) =>
    [...(item.contributions ?? [])].sort((a, b) => b.date.localeCompare(a.date));

  const toggleExpanded = (item: InvestmentHolding) => {
    const nextId = expandedId === item.id ? null : item.id;
    setExpandedId(nextId);
    if (nextId && currentValueDrafts[item.id] === undefined) {
      setCurrentValueDrafts((prev) => ({
        ...prev,
        [item.id]: item.currentValue !== undefined ? String(item.currentValue) : '',
      }));
    }
  };

  return (
    <div className="fx-enter mx-auto w-full max-w-5xl space-y-4 sm:space-y-6">
      {/* Hero Total Portfolio Card + 3 Asset Summary Cards */}
      <section className="space-y-3 sm:space-y-4">
        <SpotlightCard variant="hero" className="p-5 sm:p-6">
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-hero-fg-muted uppercase">
                Total Portfolio
              </p>
              <p className="mt-1 text-3xl font-extrabold text-hero-fg sm:text-4xl">
                <AnimatedNumber value={grandTotal} noDecimals className="fx-hero-amount" />
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {addedThisMonth > 0 ? (
                  <span className="inline-flex items-center rounded-full border border-hero-fg/20 bg-hero-fg/12 px-3 py-1 text-xs font-semibold text-hero-fg backdrop-blur-xs">
                    +<AnimatedNumber value={addedThisMonth} noDecimals /> this month
                  </span>
                ) : (
                  <span className="text-xs text-hero-fg-muted">
                    Tracked separately from monthly spending
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={openAddModal}
              className="fx-btn-primary inline-flex min-h-[44px] items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm"
            >
              <Plus className="h-4 w-4" />
              {currentTabMeta.addLabel}
            </button>
          </div>
        </SpotlightCard>

        {/* 3 Asset Summary Cards (horizontal snap strip on mobile, 3-col grid on laptop) */}
        <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-1 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:pb-0">
          <SpotlightCard
            interactive
            className="flex min-w-[200px] shrink-0 snap-start flex-col p-4 sm:min-w-0 sm:p-5"
          >
            <div className="flex items-center gap-1.5 text-xs font-medium text-fg-muted">
              <TrendingUp className="h-3.5 w-3.5 text-stocks" />
              Stocks
            </div>
            <p className="mt-1.5 text-lg font-bold text-stocks sm:text-xl">
              <AnimatedNumber value={stockTotal} className="fx-hero-amount" />
            </p>
          </SpotlightCard>

          <SpotlightCard
            interactive
            className="flex min-w-[200px] shrink-0 snap-start flex-col p-4 sm:min-w-0 sm:p-5"
          >
            <div className="flex items-center gap-1.5 text-xs font-medium text-fg-muted">
              <Layers className="h-3.5 w-3.5 text-mf" />
              Mutual Funds
            </div>
            <p className="mt-1.5 text-lg font-bold text-mf sm:text-xl">
              <AnimatedNumber value={mfTotal} className="fx-hero-amount" />
            </p>
          </SpotlightCard>

          <SpotlightCard
            interactive
            className="flex min-w-[200px] shrink-0 snap-start flex-col p-4 sm:min-w-0 sm:p-5"
          >
            <div className="flex items-center gap-1.5 text-xs font-medium text-fg-muted">
              <ShieldCheck className="h-3.5 w-3.5 text-lic" />
              LIC Paid
            </div>
            <p className="mt-1.5 text-lg font-bold text-lic sm:text-xl">
              <AnimatedNumber value={licTotal} className="fx-hero-amount" />
            </p>
          </SpotlightCard>
        </div>
      </section>

      {/* Upgraded Asset Allocation Card */}
      {grandTotal > 0 && (
        <SpotlightCard className="p-4 sm:p-5">
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold text-fg">Asset allocation</h3>
            <span className="text-[11px] font-medium text-fg-muted">
              Total <AnimatedNumber value={grandTotal} noDecimals />
            </span>
          </div>
          <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-bg p-0.5">
            {(['stock', 'mutual_fund', 'lic'] as InvestmentKind[]).map((kind) => {
              const total = kind === 'stock' ? stockTotal : kind === 'mutual_fund' ? mfTotal : licTotal;
              const pct = grandTotal > 0 ? (total / grandTotal) * 100 : 0;
              if (pct <= 0) return null;
              const meta = ALLOCATION_META[kind];
              return (
                <div
                  key={kind}
                  className={`fx-bar-shimmer h-full first:rounded-l-full last:rounded-r-full transition-[width] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${meta.bgClass}`}
                  style={{
                    width: `${pct}%`,
                    boxShadow: `0 0 18px ${meta.glowVar}`,
                  }}
                  title={`${meta.label}: ${formatINR(total)} (${Math.round(pct)}%)`}
                />
              );
            })}
          </div>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {(['stock', 'mutual_fund', 'lic'] as InvestmentKind[]).map((kind) => {
              const total = kind === 'stock' ? stockTotal : kind === 'mutual_fund' ? mfTotal : licTotal;
              const pct = grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0;
              const meta = ALLOCATION_META[kind];
              return (
                <div
                  key={kind}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border/70 bg-bg/60 px-3 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.bgClass}`}
                    />
                    <span className="truncate font-medium text-fg-muted">
                      {meta.label}
                    </span>
                  </div>
                  <span className="tabular-nums shrink-0 font-semibold text-fg">
                    <AnimatedNumber value={total} noDecimals />{' '}
                    <span className="font-normal text-fg-subtle">{pct}%</span>
                  </span>
                </div>
              );
            })}
          </div>
        </SpotlightCard>
      )}

      {/* Tabs + Sort Pill */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div role="tablist" aria-label="Investment tabs" className="flex flex-wrap gap-2">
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
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-all duration-150 active:scale-[0.98] sm:min-h-9 ${
                  isActive
                    ? 'bg-accent text-accent-fg shadow-xs'
                    : 'text-fg-muted hover:bg-surface-hover/60 hover:text-fg'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] ${
                    isActive
                      ? 'bg-accent-fg/15 text-accent-fg'
                      : 'bg-surface-elevated text-fg-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={cycleSortMode}
          aria-label={`Sort holdings: ${SORT_LABELS[sortMode]}`}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-border-hover hover:bg-surface-hover hover:text-fg"
        >
          <ArrowUpDown className="h-3.5 w-3.5" />
          <span>{SORT_LABELS[sortMode]}</span>
        </button>
      </div>

      {/* Entries List */}
      <SpotlightCard className="p-4 sm:p-6">
        {tabItems.length === 0 ? (
          <p className="py-8 text-center text-xs text-fg-muted">{currentTabMeta.emptyText}</p>
        ) : (
          <div className="divide-y divide-border">
            {tabItems.map((item) => {
              const isExpanded = expandedId === item.id;
              const contribs = sortedContributions(item);
              const fundedThisMonth = fundedThisMonthIds.has(item.id);
              const licStatus = getLicStatus(item, todayISO);
              const hasCurrentValue =
                item.currentValue !== undefined && Number.isFinite(item.currentValue);
              const pnl = hasCurrentValue ? (item.currentValue as number) - item.amount : 0;
              const pnlPct =
                hasCurrentValue && item.amount > 0 ? (pnl / item.amount) * 100 : 0;
              const draftVal =
                currentValueDrafts[item.id] ??
                (item.currentValue !== undefined ? String(item.currentValue) : '');

              return (
                <div key={item.id}>
                  <div className="flex items-center gap-2 rounded-lg px-2 py-3 transition-colors duration-150 hover:bg-surface-hover/50">
                    <button
                      type="button"
                      onClick={() => toggleExpanded(item)}
                      aria-expanded={isExpanded}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                    >
                      <History className="h-3.5 w-3.5 shrink-0 text-fg-muted" />
                      <span
                        className={`min-w-0 truncate text-xs font-semibold text-fg sm:text-sm ${
                          item.kind === 'stock' ? 'font-mono tracking-[0.02em]' : ''
                        }`}
                      >
                        {item.name}
                      </span>
                      {fundedThisMonth && (
                        <span
                          title="Funded this month"
                          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-income/12 px-1.5 py-0.5 text-[10px] font-semibold text-income"
                        >
                          <span className="h-1.5 w-1.5 rounded-full bg-income" />
                          <span className="hidden sm:inline">This mo</span>
                        </span>
                      )}
                      {licStatus && (
                        <span
                          className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-flex ${licStatus.badgeClass}`}
                        >
                          {licStatus.label}
                        </span>
                      )}
                      {isExpanded ? (
                        <ChevronUp className="ml-auto h-3.5 w-3.5 shrink-0 text-fg-muted" />
                      ) : (
                        <ChevronDown className="ml-auto h-3.5 w-3.5 shrink-0 text-fg-muted" />
                      )}
                    </button>

                    <div className="ml-auto flex shrink-0 items-center gap-1.5">
                      <div className="text-right">
                        <span className="block text-xs font-bold text-fg sm:text-sm">
                          <AnimatedNumber value={item.amount} />
                        </span>
                        {hasCurrentValue && (
                          <span
                            className={`tabular-nums inline-block rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              pnl >= 0
                                ? 'bg-income/12 text-income'
                                : 'bg-expense/12 text-expense'
                            }`}
                          >
                            <AnimatedNumber value={pnl} showSign noDecimals /> (
                            {pnl >= 0 ? '+' : ''}
                            {pnlPct.toFixed(1)}%)
                          </span>
                        )}
                      </div>

                      <div className="hidden items-center gap-1.5 sm:flex">
                        <button
                          type="button"
                          onClick={() => openContribModal(item)}
                          aria-label={`Log contribution to ${item.name}`}
                          title="Log contribution"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface-elevated text-fg transition-all duration-150 hover:border-border-hover hover:bg-surface-hover active:scale-[0.98]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          aria-label={`Edit ${item.name}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-fg-muted transition-all duration-150 hover:border-border-hover hover:bg-surface-hover hover:text-fg active:scale-[0.98]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteInvestment(item.id)}
                          aria-label={`Delete ${item.name}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border text-fg-muted transition-all duration-150 hover:border-expense/40 hover:bg-expense/10 hover:text-expense active:scale-[0.98]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mb-3 ml-2 space-y-3 rounded-xl border border-border bg-bg/70 p-3 sm:ml-5">
                      {/* LIC Metadata */}
                      {item.kind === 'lic' && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-surface px-2.5 py-2 text-xs">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="text-fg-muted">
                              Next Due:{' '}
                              <span className="tabular-nums font-medium text-fg">
                                {item.nextDueDate
                                  ? formatDateDisplay(item.nextDueDate)
                                  : 'Not set'}
                              </span>
                            </span>
                            <span className="text-fg-muted">
                              Frequency:{' '}
                              <span className="font-medium text-fg">
                                {item.frequency ? FREQUENCY_LABELS[item.frequency] : 'Annual'}
                              </span>
                            </span>
                          </div>
                          {licStatus && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${licStatus.badgeClass}`}
                            >
                              {licStatus.label}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Optional Current Value Inline Editor */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/60 bg-surface px-2.5 py-2">
                        <label
                          htmlFor={`cv-${item.id}`}
                          className="text-[11px] font-medium text-fg-muted"
                        >
                          Current value (₹, optional)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            id={`cv-${item.id}`}
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            placeholder="Blank = invested only"
                            value={draftVal}
                            onChange={(e) =>
                              setCurrentValueDrafts((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                            onBlur={() => handleSaveCurrentValue(item, draftVal)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSaveCurrentValue(item, draftVal);
                              }
                            }}
                            className="fx-input tabular-nums h-8 w-36 px-2.5 text-xs font-semibold"
                          />
                          {draftVal !== '' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCurrentValueDrafts((prev) => ({ ...prev, [item.id]: '' }));
                                handleSaveCurrentValue(item, '');
                              }}
                              className="rounded-md border border-border px-2 py-1 text-[11px] text-fg-muted hover:bg-surface-hover hover:text-fg"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Contribution History Header + Mobile Actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold tracking-wide text-fg-muted uppercase">
                          Recent top-ups
                        </p>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openContribModal(item)}
                            className="fx-btn-primary inline-flex min-h-[36px] items-center gap-1 px-2.5 py-1 text-[11px]"
                          >
                            <Plus className="h-3 w-3" />
                            Log contribution
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            aria-label={`Edit ${item.name}`}
                            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border bg-surface text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg sm:hidden"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteInvestment(item.id)}
                            aria-label={`Delete ${item.name}`}
                            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-border bg-surface text-fg-muted transition-colors hover:border-expense/40 hover:bg-expense/10 hover:text-expense sm:hidden"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {contribs.length === 0 ? (
                        <p className="py-1.5 text-[11px] text-fg-muted">
                          No dated contributions yet. The total above includes all recorded amounts.
                        </p>
                      ) : (
                        <div className="space-y-1">
                          {contribs.map((c) => (
                            <div
                              key={c.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-border/50 bg-surface px-2.5 py-1.5 text-xs transition-colors duration-150 hover:bg-surface-hover/50"
                            >
                              <div className="min-w-0 flex-1">
                                <span className="tabular-nums text-fg-muted">
                                  {formatDateDisplay(c.date)}
                                </span>
                                {c.note && (
                                  <span className="ml-2 truncate text-[11px] text-fg-subtle">
                                    · {c.note}
                                  </span>
                                )}
                              </div>
                              <span
                                data-amount=""
                                className="privacy-amount tabular-nums font-semibold text-fg"
                              >
                                {formatINR(c.amount)}
                              </span>
                              <span className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openContribModal(item, c)}
                                  aria-label={`Edit contribution on ${formatDateDisplay(c.date)}`}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-md text-fg-muted transition-all duration-150 hover:bg-surface-hover hover:text-fg active:scale-[0.98] sm:h-8 sm:w-8"
                                >
                                  <Edit3 className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteContribution(item.id, c.id)}
                                  aria-label={`Delete contribution on ${formatDateDisplay(c.date)}`}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-md text-fg-muted transition-all duration-150 hover:bg-expense/10 hover:text-expense active:scale-[0.98] sm:h-8 sm:w-8"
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
      </SpotlightCard>

      {/* Add / Edit Holding Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 p-4 backdrop-blur-[2px]">
          <SpotlightCard className="animate-modal w-full max-w-md p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-fg">
                {editingItem ? `Edit ${editingItem.name}` : currentTabMeta.addLabel}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close modal"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg-muted">
                  {currentTabMeta.nameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="fx-input min-h-[44px] w-full px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg-muted">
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
                  className="fx-input tabular-nums min-h-[44px] w-full px-3.5 py-2 text-sm font-semibold"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-fg-muted">
                  <CalendarDays className="h-3.5 w-3.5 text-fg-muted" />
                  Date
                </label>
                <input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="fx-input tabular-nums min-h-[44px] w-full px-3.5 py-2 text-sm"
                />
              </div>

              {(editingItem?.kind ?? activeTab) === 'lic' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-fg-muted">
                      Next Due Date
                    </label>
                    <input
                      type="date"
                      value={formNextDueDate}
                      onChange={(e) => setFormNextDueDate(e.target.value)}
                      className="fx-input tabular-nums min-h-[44px] w-full px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-fg-muted">
                      Frequency
                    </label>
                    <select
                      value={formFrequency}
                      onChange={(e) =>
                        setFormFrequency(e.target.value as 'monthly' | 'quarterly' | 'annual')
                      }
                      className="fx-input min-h-[44px] w-full px-3 py-2 text-sm"
                    >
                      <option value="monthly">Monthly</option>
                      <option value="quarterly">Quarterly</option>
                      <option value="annual">Annual</option>
                    </select>
                  </div>
                </div>
              )}

              {!editingItem && /^\d{4}-\d{2}-\d{2}$/.test(formDate) && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-bg p-3 text-xs text-fg-muted transition hover:border-border-hover">
                  <input
                    type="checkbox"
                    checked={syncToMonth}
                    onChange={(e) => setSyncToMonth(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-accent"
                  />
                  <span>
                    Also add this amount to{' '}
                    <span className="font-semibold text-fg">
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
                  className="min-h-[44px] rounded-xl border border-border px-4 py-2 text-xs font-semibold text-fg-muted transition-all duration-150 hover:border-border-hover hover:bg-surface-hover hover:text-fg active:scale-[0.98]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="fx-btn-primary min-h-[44px] px-5 py-2 text-xs"
                >
                  {editingItem ? 'Save' : 'Add'}
                </button>
              </div>
            </form>
          </SpotlightCard>
        </div>
      )}

      {/* Contribution Add/Edit Modal */}
      {contribModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-bg/80 p-4 backdrop-blur-[2px]">
          <SpotlightCard className="animate-modal w-full max-w-sm p-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-fg">
                {contribModal.editing ? 'Edit contribution' : 'Log contribution'}
              </h3>
              <button
                type="button"
                onClick={() => setContribModal(null)}
                aria-label="Close modal"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p
              data-amount=""
              className="privacy-amount tabular-nums mt-1 truncate text-xs text-fg-muted"
            >
              {contribModal.holding.name} · current total{' '}
              {formatINR(contribModal.holding.amount)}
            </p>

            <form onSubmit={handleContribSubmit} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg-muted">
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
                  className="fx-input tabular-nums min-h-[44px] w-full px-3.5 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg-muted">
                  Date
                </label>
                <input
                  type="date"
                  required
                  value={contribDate}
                  onChange={(e) => setContribDate(e.target.value)}
                  className="fx-input tabular-nums min-h-[44px] w-full px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-fg-muted">
                  Note (optional — units / SIP note)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Monthly SIP · 12.4 units"
                  value={contribNote}
                  onChange={(e) => setContribNote(e.target.value)}
                  className="fx-input min-h-[44px] w-full px-3.5 py-2 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setContribModal(null)}
                  className="min-h-[44px] rounded-xl border border-border px-4 py-2 text-xs font-semibold text-fg-muted transition-all duration-150 hover:border-border-hover hover:bg-surface-hover hover:text-fg active:scale-[0.98]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="fx-btn-primary min-h-[44px] px-5 py-2 text-xs"
                >
                  {contribModal.editing ? 'Save' : 'Add'}
                </button>
              </div>
            </form>
          </SpotlightCard>
        </div>
      )}
    </div>
  );
}
