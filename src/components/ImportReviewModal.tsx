import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Layers,
  List,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { UNCATEGORIZED_CATEGORY } from '../data/defaults';
import type { CategoryDef, PendingImportItem, PendingImportState } from '../types';
import { formatDateDisplay, formatINR } from '../utils/format';

export interface ImportReviewModalProps {
  pendingImport: PendingImportState | null;
  categories: CategoryDef[];
  onAcceptItem: (txId: string) => void;
  onChangeItemCategory: (txId: string, newCategory: string) => void; // auto-accepts item!
  onAcceptGroup: (merchant: string) => void; // accepts all categorised items for a merchant
  onChangeGroupCategory: (merchant: string, newCategory: string) => void; // sets & accepts group
  onAcceptAllShown: (visibleTxIds: string[]) => void; // accepts all shown categorised items
  onFinishImport: () => void;
  onCancelImport: () => void; // discard pending import
}

type FilterMode = 'all' | 'pending' | 'accepted' | 'uncategorized';

interface MerchantGroup {
  key: string;
  displayName: string;
  items: PendingImportItem[];
  totalDebit: number;
  totalCredit: number;
  netVolume: number;
  keywords: string[];
  commonCategory: string | null;
  categorizedCount: number;
  acceptedCategorizedCount: number;
  pendingCategorizedCount: number;
  uncategorizedCount: number;
}

function getNormalizedMerchant(item: PendingImportItem): string {
  return item.transaction.merchant.trim().toUpperCase() || 'UNKNOWN';
}

function getItemCategory(item: PendingImportItem): string {
  return item.suggestedCategory || item.transaction.category || UNCATEGORIZED_CATEGORY;
}

function formatAmountText(amount: number, type: 'DR' | 'CR'): string {
  return `${type === 'CR' ? '+' : '-'}${formatINR(amount)}`;
}

export function ImportReviewModal(props: ImportReviewModalProps) {
  if (!props.pendingImport) return null;
  return (
    <ImportReviewModalInner
      key={props.pendingImport.id}
      {...props}
      pendingImport={props.pendingImport}
    />
  );
}

interface InnerProps extends Omit<ImportReviewModalProps, 'pendingImport'> {
  pendingImport: PendingImportState;
}

function ImportReviewModalInner({
  pendingImport,
  categories,
  onAcceptItem,
  onChangeItemCategory,
  onAcceptGroup,
  onChangeGroupCategory,
  onAcceptAllShown,
  onFinishImport,
  onCancelImport,
}: InnerProps) {
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [groupByMerchant, setGroupByMerchant] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  // Lock body scroll while the full-height review modal is open
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    if (!confirmingDiscard) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setConfirmingDiscard(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmingDiscard]);

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) {
      map.set(cat.name, cat.color);
    }
    return map;
  }, [categories]);

  const categoryNames = useMemo(() => categories.map((c) => c.name), [categories]);

  // Overall progress metrics (across the entire pending import, unaffected by filters)
  const stats = useMemo(() => {
    let totalCategorized = 0;
    let acceptedCategorized = 0;
    let uncategorizedCount = 0;
    let acceptedAll = 0;

    for (const item of pendingImport.items) {
      if (item.isUncategorized) {
        uncategorizedCount += 1;
      } else {
        totalCategorized += 1;
        if (item.accepted) {
          acceptedCategorized += 1;
        }
      }
      if (item.accepted) {
        acceptedAll += 1;
      }
    }

    const pendingCategorizedCount = totalCategorized - acceptedCategorized;
    const progressPercent =
      totalCategorized === 0 ? 100 : Math.round((acceptedCategorized / totalCategorized) * 100);

    return {
      total: pendingImport.items.length,
      totalCategorized,
      acceptedCategorized,
      pendingCategorizedCount,
      uncategorizedCount,
      acceptedAll,
      progressPercent,
    };
  }, [pendingImport.items]);

  // Filter items by search & active pill
  const visibleItems = useMemo(() => {
    const query = search.trim().toLowerCase();

    return pendingImport.items.filter((item) => {
      if (filterMode === 'pending' && (item.isUncategorized || item.accepted)) return false;
      if (filterMode === 'accepted' && !item.accepted) return false;
      if (filterMode === 'uncategorized' && !item.isUncategorized) return false;

      if (!query) return true;

      const merchant = item.transaction.merchant.toLowerCase();
      const description = item.transaction.description.toLowerCase();
      const keyword = (item.matchedRuleKeyword ?? '').toLowerCase();
      const category = getItemCategory(item).toLowerCase();
      const refNo = (item.transaction.refNo ?? '').toLowerCase();

      return (
        merchant.includes(query) ||
        description.includes(query) ||
        keyword.includes(query) ||
        category.includes(query) ||
        refNo.includes(query)
      );
    });
  }, [pendingImport.items, search, filterMode]);

  const visibleUnacceptedCategorizedIds = useMemo(
    () =>
      visibleItems
        .filter((item) => !item.isUncategorized && !item.accepted)
        .map((item) => item.transaction.id),
    [visibleItems]
  );

  // Build grouped view from currently visible items
  const merchantGroups = useMemo<MerchantGroup[]>(() => {
    if (!groupByMerchant) return [];

    const map = new Map<string, PendingImportItem[]>();
    for (const item of visibleItems) {
      const key = getNormalizedMerchant(item);
      const list = map.get(key);
      if (list) {
        list.push(item);
      } else {
        map.set(key, [item]);
      }
    }

    const groups: MerchantGroup[] = [];
    for (const [key, items] of map.entries()) {
      let totalDebit = 0;
      let totalCredit = 0;
      let categorizedCount = 0;
      let acceptedCategorizedCount = 0;
      let uncategorizedCount = 0;
      const keywordSet = new Set<string>();
      const categorySet = new Set<string>();

      for (const item of items) {
        if (item.transaction.type === 'DR') {
          totalDebit += item.transaction.amount;
        } else {
          totalCredit += item.transaction.amount;
        }
        if (item.matchedRuleKeyword) {
          keywordSet.add(item.matchedRuleKeyword);
        }
        categorySet.add(getItemCategory(item));

        if (item.isUncategorized) {
          uncategorizedCount += 1;
        } else {
          categorizedCount += 1;
          if (item.accepted) {
            acceptedCategorizedCount += 1;
          }
        }
      }

      const displayName = items[0]?.transaction.merchant.trim() || key;

      groups.push({
        key,
        displayName,
        items,
        totalDebit,
        totalCredit,
        netVolume: totalDebit + totalCredit,
        keywords: Array.from(keywordSet),
        commonCategory: categorySet.size === 1 ? Array.from(categorySet)[0] : null,
        categorizedCount,
        acceptedCategorizedCount,
        pendingCategorizedCount: categorizedCount - acceptedCategorizedCount,
        uncategorizedCount,
      });
    }

    // Surface groups that still need acceptance first, then larger groups
    groups.sort((a, b) => {
      const aNeeds = a.pendingCategorizedCount > 0 ? 0 : a.categorizedCount > 0 ? 1 : 2;
      const bNeeds = b.pendingCategorizedCount > 0 ? 0 : b.categorizedCount > 0 ? 1 : 2;
      if (aNeeds !== bNeeds) return aNeeds - bNeeds;
      if (b.items.length !== a.items.length) return b.items.length - a.items.length;
      if (b.netVolume !== a.netVolume) return b.netVolume - a.netVolume;
      return a.key.localeCompare(b.key);
    });

    return groups;
  }, [groupByMerchant, visibleItems]);

  const toggleGroupExpanded = (key: string) => {
    setExpandedGroups((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const bankLabel = pendingImport.sourceBank.trim() || 'Kotak 811';
  const remaining = stats.pendingCategorizedCount;
  const canFinish = remaining === 0;
  const hasActiveFilter = search.trim().length > 0 || filterMode !== 'all';

  const filterPills: { id: FilterMode; label: string; count: number }[] = [
    { id: 'all', label: 'All', count: stats.total },
    { id: 'pending', label: 'Needs acceptance', count: stats.pendingCategorizedCount },
    { id: 'accepted', label: 'Accepted', count: stats.acceptedAll },
    { id: 'uncategorized', label: 'Other / Uncategorized', count: stats.uncategorizedCount },
  ];

  const renderCategoryOptions = (currentCategory: string) => {
    const hasCurrent = categoryNames.includes(currentCategory);
    return (
      <>
        {!hasCurrent && currentCategory && (
          <option value={currentCategory}>{currentCategory}</option>
        )}
        {categories.map((cat) => (
          <option key={cat.id} value={cat.name}>
            {cat.name}
          </option>
        ))}
      </>
    );
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/55 p-0 backdrop-blur-[2px] md:items-center md:p-5 dark:bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-review-title"
    >
      <div className="animate-modal flex h-full w-full flex-col overflow-hidden bg-[#F8FAFC] shadow-2xl md:h-[90vh] md:max-w-6xl md:rounded-2xl md:border md:border-[#E2E8F0] dark:bg-[#0F172A] dark:md:border-slate-700">
        {/* Header */}
        <header className="shrink-0 border-b border-[#E2E8F0] bg-white px-4 py-3.5 sm:px-6 sm:py-4 dark:border-slate-700/80 dark:bg-[#1E293B]">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id="import-review-title"
                  className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg dark:text-slate-100"
                >
                  Review Import
                </h2>
                <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] dark:border-blue-800/70 dark:bg-blue-950/60 dark:text-blue-300">
                  {bankLabel}
                </span>
                <span
                  className="max-w-full truncate rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
                  title={pendingImport.fileName}
                >
                  {pendingImport.fileName}
                </span>
              </div>

              <p className="mt-1.5 text-xs leading-relaxed text-slate-500 sm:text-[13px] dark:text-slate-400">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {stats.total} new {stats.total === 1 ? 'row' : 'rows'}
                </span>
                <span className="mx-1.5 text-slate-300 dark:text-slate-600">•</span>
                <span>
                  {pendingImport.duplicateCount}{' '}
                  {pendingImport.duplicateCount === 1 ? 'duplicate' : 'duplicates'} skipped
                </span>
                <span className="mx-1.5 text-slate-300 dark:text-slate-600">•</span>
                <span
                  className={
                    stats.pendingCategorizedCount > 0
                      ? 'font-medium text-amber-700 dark:text-amber-400'
                      : 'font-medium text-[#047857] dark:text-emerald-400'
                  }
                >
                  {stats.pendingCategorizedCount} to accept
                </span>
                <span className="mx-1.5 text-slate-300 dark:text-slate-600">•</span>
                <span>{stats.uncategorizedCount} saved as Other</span>
              </p>
            </div>

            <button
              type="button"
              onClick={() => setConfirmingDiscard((v) => !v)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-400 transition hover:border-[#E2E8F0] hover:bg-slate-100 hover:text-slate-700 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label="Discard pending import"
              title="Discard pending import"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          {/* Progress bar */}
          <div className="mt-3 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ease-out ${
                  canFinish ? 'bg-emerald-500' : 'bg-[#2563EB]'
                }`}
                style={{ width: `${stats.progressPercent}%` }}
              />
            </div>
            <span className="tabular-nums shrink-0 text-xs font-medium text-slate-600 dark:text-slate-300">
              {stats.acceptedCategorized} / {stats.totalCategorized} accepted
            </span>
          </div>

          {/* Inline discard confirmation */}
          {confirmingDiscard && (
            <div className="animate-fade-in mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 dark:border-rose-900/70 dark:bg-rose-950/40">
              <div className="flex items-center gap-2 text-xs font-medium text-rose-800 dark:text-rose-200">
                <Trash2 className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                <span>Discard pending review? All unaccepted progress for this file will be lost.</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmingDiscard(false)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Keep reviewing
                </button>
                <button
                  type="button"
                  onClick={onCancelImport}
                  className="rounded-lg bg-[#B91C1C] px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-500"
                >
                  Discard
                </button>
              </div>
            </div>
          )}
        </header>

        {/* Controls Bar */}
        <div className="shrink-0 space-y-2.5 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-[#0F172A]">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            {/* Search input */}
            <div className="relative flex-1 lg:max-w-md">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search merchant, description, rule, or category..."
                aria-label="Search import rows"
                className="w-full rounded-xl border border-[#E2E8F0] bg-white py-2 pr-9 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Right controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setGroupByMerchant((v) => !v)}
                aria-pressed={groupByMerchant}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  groupByMerchant
                    ? 'border-blue-300 bg-blue-50 text-[#2563EB] dark:border-blue-700/80 dark:bg-blue-950/60 dark:text-blue-300'
                    : 'border-[#E2E8F0] bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {groupByMerchant ? (
                  <Layers className="h-3.5 w-3.5" />
                ) : (
                  <List className="h-3.5 w-3.5" />
                )}
                <span>Group by merchant</span>
                <span
                  className={`ml-0.5 inline-block h-4 w-7 rounded-full p-0.5 transition ${
                    groupByMerchant ? 'bg-[#2563EB]' : 'bg-slate-300 dark:bg-slate-600'
                  }`}
                  aria-hidden="true"
                >
                  <span
                    className={`block h-3 w-3 rounded-full bg-white shadow-xs transition-transform ${
                      groupByMerchant ? 'translate-x-3' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                disabled={visibleUnacceptedCategorizedIds.length === 0}
                onClick={() => onAcceptAllShown(visibleUnacceptedCategorizedIds)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#047857] transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:border-[#E2E8F0] disabled:bg-white disabled:text-slate-400 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70 dark:disabled:border-slate-700 dark:disabled:bg-[#1E293B] dark:disabled:text-slate-500"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>
                  Accept all shown
                  {visibleUnacceptedCategorizedIds.length > 0
                    ? ` (${visibleUnacceptedCategorizedIds.length})`
                    : ''}
                </span>
              </button>
            </div>
          </div>

          {/* Filter pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {filterPills.map((pill) => {
              const active = filterMode === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterMode(pill.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-xs'
                      : 'border-[#E2E8F0] bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <span>{pill.label}</span>
                  <span
                    className={`tabular-nums rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {pill.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-6 sm:py-4">
          {visibleItems.length === 0 ? (
            <div className="flex h-full min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-[#E2E8F0] bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-[#1E293B]">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                <Search className="h-5 w-5" />
              </div>
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-100">
                No matching rows
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                {hasActiveFilter
                  ? 'No transactions match your current search or filter. Try adjusting them to see more rows.'
                  : 'This import has no rows to display.'}
              </p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setFilterMode('all');
                  }}
                  className="mt-4 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#2563EB] transition hover:bg-blue-50 dark:border-slate-700 dark:bg-slate-800 dark:text-blue-400 dark:hover:bg-slate-700"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : groupByMerchant ? (
            /* Grouped by merchant view */
            <div className="space-y-2.5">
              {merchantGroups.map((group) => {
                const isExpanded = Boolean(expandedGroups[group.key]);
                const allCategorizedAccepted =
                  group.categorizedCount > 0 && group.pendingCategorizedCount === 0;
                const onlyUncategorized = group.categorizedCount === 0;
                const dotColor = group.commonCategory
                  ? categoryColorMap.get(group.commonCategory)
                  : undefined;

                return (
                  <div
                    key={group.key}
                    className={`overflow-hidden rounded-2xl border bg-white transition dark:bg-[#1E293B] ${
                      allCategorizedAccepted
                        ? 'border-emerald-200/80 dark:border-emerald-900/50'
                        : 'border-[#E2E8F0] dark:border-slate-700'
                    }`}
                  >
                    <div className="flex flex-col gap-3 p-3.5 sm:p-4 lg:flex-row lg:items-center lg:gap-4">
                      {/* Left: chevron + merchant info */}
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => toggleGroupExpanded(group.key)}
                          aria-expanded={isExpanded}
                          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${group.displayName} transactions`}
                          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                        >
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => toggleGroupExpanded(group.key)}
                              className="truncate text-left text-sm font-semibold text-slate-900 hover:text-[#2563EB] dark:text-slate-100 dark:hover:text-blue-400"
                            >
                              {group.displayName}
                            </button>
                            <span className="tabular-nums inline-flex items-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              ×{group.items.length}
                            </span>
                            {group.pendingCategorizedCount > 0 && (
                              <span className="tabular-nums inline-flex items-center rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                                {group.pendingCategorizedCount} pending
                              </span>
                            )}
                          </div>

                          {/* Matched rule keywords */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            {group.keywords.length > 0 ? (
                              group.keywords.map((kw) => (
                                <span
                                  key={kw}
                                  className="inline-flex items-center gap-1 rounded-full border border-blue-200/80 bg-blue-50/70 px-2 py-0.5 text-[11px] font-medium text-[#2563EB] dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-300"
                                >
                                  <Tag className="h-2.5 w-2.5" />
                                  Rule: {kw}
                                </span>
                              ))
                            ) : onlyUncategorized ? (
                              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                                No rule → Other
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                                Manual / Assigned
                              </span>
                            )}
                            {!onlyUncategorized && group.uncategorizedCount > 0 && (
                              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                                ({group.uncategorizedCount} Other)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: amount + category select + action */}
                      <div className="flex flex-col gap-2.5 pl-9 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between lg:flex-nowrap lg:justify-end lg:pl-0">
                        {/* Amount summary */}
                        <div className="tabular-nums flex flex-row items-center gap-2 text-right sm:min-w-[120px] sm:flex-col sm:items-end sm:gap-0.5">
                          {group.totalDebit > 0 && (
                            <span className="text-sm font-semibold text-[#B91C1C] dark:text-red-400">
                              {formatAmountText(group.totalDebit, 'DR')}
                            </span>
                          )}
                          {group.totalCredit > 0 && (
                            <span className="text-sm font-semibold text-[#047857] dark:text-emerald-400">
                              {formatAmountText(group.totalCredit, 'CR')}
                            </span>
                          )}
                        </div>

                        {/* Shared Category dropdown */}
                        <div className="relative flex min-w-0 flex-1 items-center sm:w-52 sm:flex-initial">
                          {dotColor && (
                            <span
                              className="pointer-events-none absolute left-2.5 h-2 w-2 rounded-full"
                              style={{ backgroundColor: dotColor }}
                              aria-hidden="true"
                            />
                          )}
                          <select
                            aria-label={`Set category for all ${group.displayName} rows`}
                            value={group.commonCategory ?? ''}
                            onChange={(e) => {
                              if (e.target.value) {
                                onChangeGroupCategory(group.key, e.target.value);
                              }
                            }}
                            className={`w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-7 text-xs font-medium text-slate-800 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 ${
                              dotColor ? 'pl-6' : 'pl-2.5'
                            }`}
                          >
                            {group.commonCategory === null && (
                              <option value="" disabled>
                                Mixed categories
                              </option>
                            )}
                            {renderCategoryOptions(group.commonCategory ?? '')}
                          </select>
                        </div>

                        {/* Group status / Accept button */}
                        <div className="flex shrink-0 items-center sm:min-w-[132px] sm:justify-end">
                          {onlyUncategorized ? (
                            <span className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              Auto-saved as Other
                            </span>
                          ) : allCategorizedAccepted ? (
                            <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#047857] dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                              <Check className="h-3.5 w-3.5" />
                              Accepted
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onAcceptGroup(group.key)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                            >
                              <Check className="h-3.5 w-3.5" />
                              Accept group
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Expanded individual transactions */}
                    {isExpanded && (
                      <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] bg-[#F8FAFC] dark:divide-slate-700/70 dark:border-slate-700/80 dark:bg-[#0F172A]/70">
                        {group.items.map((item) => {
                          const tx = item.transaction;
                          const itemCat = getItemCategory(item);
                          return (
                            <div
                              key={tx.id}
                              className="flex flex-col gap-1.5 px-4 py-2.5 pl-12 text-xs sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                                  <span className="tabular-nums shrink-0 font-medium text-slate-600 dark:text-slate-300">
                                    {formatDateDisplay(tx.date)}
                                  </span>
                                  <span className="truncate text-slate-500 dark:text-slate-400">
                                    {tx.description}
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center justify-between gap-3 sm:justify-end">
                                <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700">
                                  {itemCat}
                                </span>
                                <span
                                  className={`tabular-nums min-w-[92px] text-right font-semibold ${
                                    tx.type === 'CR'
                                      ? 'text-[#047857] dark:text-emerald-400'
                                      : 'text-[#B91C1C] dark:text-red-400'
                                  }`}
                                >
                                  {formatAmountText(tx.amount, tx.type)}
                                </span>
                                <span className="w-16 text-right text-[11px] font-medium">
                                  {item.isUncategorized ? (
                                    <span className="text-slate-400 dark:text-slate-500">Other</span>
                                  ) : item.accepted ? (
                                    <span className="text-[#047857] dark:text-emerald-400">
                                      Accepted
                                    </span>
                                  ) : (
                                    <span className="text-amber-600 dark:text-amber-400">
                                      Pending
                                    </span>
                                  )}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* Flat row view */
            <div className="space-y-2">
              {/* Desktop column header */}
              <div className="hidden grid-cols-[96px_minmax(0,1.6fr)_116px_200px_154px] items-center gap-3 px-4 pb-1 text-[11px] font-semibold tracking-wide text-slate-400 uppercase lg:grid dark:text-slate-500">
                <span>Date</span>
                <span>Merchant / Description</span>
                <span className="text-right">Amount</span>
                <span>Category</span>
                <span className="text-right">Status</span>
              </div>

              {visibleItems.map((item) => {
                const tx = item.transaction;
                const currentCategory = getItemCategory(item);
                const dotColor = categoryColorMap.get(currentCategory);
                const displayMerchant = tx.merchant.trim() || tx.description;
                const showSubDescription =
                  tx.description.trim().toLowerCase() !== displayMerchant.trim().toLowerCase();

                return (
                  <div
                    key={tx.id}
                    className={`rounded-2xl border bg-white p-3.5 transition lg:grid lg:grid-cols-[96px_minmax(0,1.6fr)_116px_200px_154px] lg:items-center lg:gap-3 lg:px-4 lg:py-3 dark:bg-[#1E293B] ${
                      !item.isUncategorized && item.accepted
                        ? 'border-emerald-200/80 dark:border-emerald-900/50'
                        : 'border-[#E2E8F0] hover:border-slate-300 dark:border-slate-700 dark:hover:border-slate-600'
                    }`}
                  >
                    {/* Date + mobile amount row */}
                    <div className="flex items-center justify-between gap-2 lg:block">
                      <span className="tabular-nums text-xs font-medium text-slate-500 dark:text-slate-400">
                        {formatDateDisplay(tx.date)}
                      </span>
                      <span
                        className={`tabular-nums text-sm font-semibold lg:hidden ${
                          tx.type === 'CR'
                            ? 'text-[#047857] dark:text-emerald-400'
                            : 'text-[#B91C1C] dark:text-red-400'
                        }`}
                      >
                        {formatAmountText(tx.amount, tx.type)}
                      </span>
                    </div>

                    {/* Merchant + description + rule pill */}
                    <div className="mt-1.5 min-w-0 lg:mt-0">
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {displayMerchant}
                      </p>
                      {showSubDescription && (
                        <p
                          className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400"
                          title={tx.description}
                        >
                          {tx.description}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {item.matchedRuleKeyword ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-blue-200/80 bg-blue-50/70 px-2 py-0.5 text-[11px] font-medium text-[#2563EB] dark:border-blue-800/60 dark:bg-blue-950/40 dark:text-blue-300">
                            <Sparkles className="h-2.5 w-2.5" />
                            Rule: {item.matchedRuleKeyword}
                          </span>
                        ) : item.isUncategorized ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                            No rule <ArrowRight className="h-2.5 w-2.5" /> Other
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                            Assigned
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Desktop Amount */}
                    <div className="hidden text-right lg:block">
                      <span
                        className={`tabular-nums text-sm font-semibold ${
                          tx.type === 'CR'
                            ? 'text-[#047857] dark:text-emerald-400'
                            : 'text-[#B91C1C] dark:text-red-400'
                        }`}
                      >
                        {formatAmountText(tx.amount, tx.type)}
                      </span>
                    </div>

                    {/* Category select */}
                    <div className="mt-3 flex items-center gap-2 lg:mt-0">
                      <div className="relative flex-1">
                        {dotColor && (
                          <span
                            className="pointer-events-none absolute top-1/2 left-2.5 h-2 w-2 -translate-y-1/2 rounded-full"
                            style={{ backgroundColor: dotColor }}
                            aria-hidden="true"
                          />
                        )}
                        <select
                          aria-label={`Category for ${displayMerchant}`}
                          value={currentCategory}
                          onChange={(e) => onChangeItemCategory(tx.id, e.target.value)}
                          className={`w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] py-2 pr-7 text-xs font-medium text-slate-800 focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-100 ${
                            dotColor ? 'pl-6' : 'pl-2.5'
                          }`}
                        >
                          {renderCategoryOptions(currentCategory)}
                        </select>
                      </div>

                      {/* Mobile status/action next to dropdown */}
                      <div className="shrink-0 lg:hidden">
                        {item.isUncategorized ? (
                          <span className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            Auto-saved as Other
                          </span>
                        ) : item.accepted ? (
                          <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#047857] dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                            <Check className="h-3.5 w-3.5" />
                            Accepted
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onAcceptItem(tx.id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Accept
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Desktop status / Accept button */}
                    <div className="hidden items-center justify-end lg:flex">
                      {item.isUncategorized ? (
                        <span className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          Auto-saved as Other
                        </span>
                      ) : item.accepted ? (
                        <span className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#047857] dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                          <Check className="h-3.5 w-3.5" />
                          Accepted
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAcceptItem(tx.id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-blue-700"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Accept
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Sticky Footer */}
        <footer
          className="shrink-0 border-t border-[#E2E8F0] bg-white px-4 py-3 sm:px-6 sm:py-3.5 dark:border-slate-700/80 dark:bg-[#1E293B]"
          style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom))' }}
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium">
                {canFinish ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#047857] dark:text-emerald-400" />
                    <span className="text-[#047857] dark:text-emerald-400">
                      All categorised rows accepted — ready to finish
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                    <span className="tabular-nums text-slate-800 dark:text-slate-100">
                      {remaining} categorised {remaining === 1 ? 'row' : 'rows'} left to accept
                    </span>
                  </>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Unfinished reviews are saved automatically if you refresh.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onFinishImport}
                disabled={!canFinish}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:shadow-none sm:w-auto dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Finish import</span>
              </button>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
