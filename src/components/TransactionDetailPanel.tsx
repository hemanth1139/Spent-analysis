import {
  AlertTriangle,
  Calendar,
  Check,
  Edit3,
  Hash,
  Lock,
  LockOpen,
  Sparkles,
  StickyNote,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { UNCATEGORIZED_CATEGORY } from '../data/defaults';
import type { CategoryDef, Transaction } from '../types';
import { extractMerchantKeyword } from '../utils/categorizer';
import { formatDateDisplay, formatINR } from '../utils/format';
import type { ManualMatchCandidate } from '../utils/manualMatcher';

export interface TransactionDetailPanelProps {
  transaction: Transaction | null;
  categories: CategoryDef[];
  possibleMatch?: ManualMatchCandidate | null;
  onClose: () => void;
  onUpdateCategory: (txId: string, newCategory: string) => void;
  onApplyAndSaveRule: (txId: string, keyword: string, category: string) => void;
  onUpdateNotes: (txId: string, notes: string) => void;
  onToggleLock: (txId: string) => void;
  onEditManualTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (tx: Transaction) => void;
  onDismissMatch?: (pairKey: string) => void;
}

export function TransactionDetailPanel(props: TransactionDetailPanelProps) {
  if (!props.transaction) return null;
  return (
    <TransactionDetailPanelInner
      key={props.transaction.id}
      {...props}
      transaction={props.transaction}
    />
  );
}

function TransactionDetailPanelInner({
  transaction: tx,
  categories,
  possibleMatch,
  onClose,
  onUpdateCategory,
  onApplyAndSaveRule,
  onUpdateNotes,
  onToggleLock,
  onEditManualTransaction,
  onDeleteTransaction,
  onDismissMatch,
}: Omit<TransactionDetailPanelProps, 'transaction'> & { transaction: Transaction }) {
  const [noteDraft, setNoteDraft] = useState(tx.notes ?? '');
  const [noteSaved, setNoteSaved] = useState(false);
  const [ruleKeyword, setRuleKeyword] = useState(
    extractMerchantKeyword(tx.description) || tx.merchant
  );
  const [showRulePrompt, setShowRulePrompt] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const isLocked = Boolean(tx.manualCategory);
  const isUncat = tx.category === UNCATEGORIZED_CATEGORY;
  const activeColor =
    categories.find((c) => c.name === tx.category)?.color ?? '#94A3B8';

  const counterpartTx = possibleMatch
    ? tx.id === possibleMatch.manualTx.id
      ? possibleMatch.importedTx
      : possibleMatch.manualTx
    : null;

  const dayDiffLabel = possibleMatch
    ? possibleMatch.dayDiff === 0
      ? 'Same day'
      : possibleMatch.dayDiff === 1
        ? '1 day apart'
        : `${possibleMatch.dayDiff} days apart`
    : '';

  const handleCategoryChange = (nextCat: string) => {
    if (nextCat === tx.category) return;
    onUpdateCategory(tx.id, nextCat);
    if (nextCat !== UNCATEGORIZED_CATEGORY) {
      if (!ruleKeyword.trim()) {
        setRuleKeyword(extractMerchantKeyword(tx.description) || tx.merchant);
      }
      setShowRulePrompt(true);
    } else {
      setShowRulePrompt(false);
    }
  };

  const handleSaveRule = () => {
    const kw = ruleKeyword.trim();
    if (!kw || isUncat) return;
    onApplyAndSaveRule(tx.id, kw, tx.category);
    setShowRulePrompt(false);
  };

  const handleSaveNote = () => {
    onUpdateNotes(tx.id, noteDraft.trim());
    setNoteSaved(true);
    window.setTimeout(() => setNoteSaved(false), 1600);
  };

  const handleDeleteManualFromMatch = () => {
    if (!possibleMatch) return;
    const isDeletingCurrent = possibleMatch.manualTx.id === tx.id;
    onDeleteTransaction(possibleMatch.manualTx);
    if (isDeletingCurrent) {
      onClose();
    }
  };

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 backdrop-blur-[2px] md:items-stretch md:justify-end dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-detail-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet md:animate-none flex max-h-[90vh] w-full flex-col rounded-t-3xl border-t border-[#E2E8F0] bg-white shadow-2xl md:fixed md:inset-y-0 md:right-0 md:h-full md:max-h-none md:w-[400px] md:rounded-none md:border-t-0 md:border-l dark:border-slate-700 dark:bg-[#1E293B]"
        style={{ paddingBottom: 'max(0px, env(safe-area-inset-bottom))' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag Handle */}
        <div className="flex justify-center pt-3 pb-1 md:hidden">
          <span className="h-1.5 w-10 rounded-full bg-slate-200 dark:bg-slate-600" />
        </div>

        {/* Header */}
        <div className="border-b border-[#E2E8F0] px-5 pt-2.5 pb-4 md:pt-5 dark:border-slate-700">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {tx.source === 'manual' ? (
                  <span className="inline-flex rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-semibold text-[#0369A1] dark:bg-sky-900/40 dark:text-sky-300">
                    Manual{tx.paymentMode ? ` · ${tx.paymentMode}` : ''}
                  </span>
                ) : (
                  <span className="inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-[#64748B] dark:bg-slate-800 dark:text-slate-300">
                    Kotak CSV
                  </span>
                )}
                {isLocked && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-300">
                    <Lock className="h-2.5 w-2.5" />
                    Locked
                  </span>
                )}
                {isUncat && (
                  <span className="inline-flex rounded-full bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-semibold text-[#B45309] dark:bg-amber-900/40 dark:text-amber-300">
                    Needs Review
                  </span>
                )}
              </div>

              <h2
                id="tx-detail-title"
                className="mt-2 break-words text-base font-semibold leading-snug text-[#0F172A] dark:text-slate-100"
              >
                {tx.merchant || tx.description}
              </h2>
              <p className="mt-1 break-words text-xs leading-relaxed text-[#64748B] dark:text-slate-400">
                {tx.description}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-xl p-1.5 text-[#64748B] transition hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-700/70 dark:hover:text-slate-100"
              aria-label="Close transaction details"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="mt-3.5 flex items-baseline justify-between gap-2">
            <span
              className={`tabular-nums text-2xl font-bold tracking-tight ${
                tx.type === 'CR'
                  ? 'text-[#047857] dark:text-emerald-400'
                  : 'text-[#B91C1C] dark:text-red-400'
              }`}
            >
              {tx.type === 'CR' ? '+' : '-'}
              {formatINR(tx.amount)}
            </span>
            <span className="rounded-full bg-[#F8FAFC] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B] ring-1 ring-[#E2E8F0] dark:bg-[#0F172A] dark:text-slate-400 dark:ring-slate-700">
              {tx.type === 'CR' ? 'Credit' : 'Debit'}
            </span>
          </div>

          {/* Metadata Strip */}
          <dl className="mt-3.5 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl bg-[#F8FAFC] p-3 text-[11px] ring-1 ring-[#E2E8F0] dark:bg-[#0F172A]/70 dark:ring-slate-700/80">
            <div className="flex items-start gap-1.5">
              <Calendar className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-slate-400" />
              <div className="min-w-0">
                <dt className="text-[10px] font-medium text-[#64748B] dark:text-slate-400">
                  Date
                </dt>
                <dd className="font-semibold text-[#0F172A] dark:text-slate-100">
                  {formatDateDisplay(tx.date)}
                </dd>
              </div>
            </div>

            {tx.balance !== undefined && (
              <div className="flex items-start gap-1.5">
                <Wallet className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-slate-400" />
                <div className="min-w-0">
                  <dt className="text-[10px] font-medium text-[#64748B] dark:text-slate-400">
                    Balance
                  </dt>
                  <dd className="tabular-nums font-semibold text-[#0F172A] dark:text-slate-100">
                    {formatINR(tx.balance)}
                    {tx.balanceType ? ` ${tx.balanceType}` : ''}
                  </dd>
                </div>
              </div>
            )}

            {tx.refNo && (
              <div className="col-span-2 flex items-start gap-1.5 border-t border-[#E2E8F0] pt-2 dark:border-slate-700/70">
                <Hash className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B] dark:text-slate-400" />
                <div className="min-w-0 flex-1">
                  <dt className="text-[10px] font-medium text-[#64748B] dark:text-slate-400">
                    Ref No.
                  </dt>
                  <dd className="break-all font-mono text-[11px] font-medium text-[#0F172A] dark:text-slate-200">
                    {tx.refNo}
                  </dd>
                </div>
              </div>
            )}
          </dl>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {/* Possible Duplicate Match Warning */}
          {possibleMatch && counterpartTx && (
            <div className="rounded-2xl border border-amber-300/90 bg-[#FEF3C7]/70 p-3.5 dark:border-amber-700/70 dark:bg-amber-900/30">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309] dark:text-amber-300" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#B45309] dark:text-amber-200">
                    Possible duplicate entry
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#92400E] dark:text-amber-200/90">
                    This may match the{' '}
                    <span className="font-semibold">
                      {counterpartTx.source === 'manual' ? 'manual' : 'Kotak CSV'}
                    </span>{' '}
                    entry{' '}
                    <span className="font-semibold">
                      {counterpartTx.merchant || counterpartTx.description}
                    </span>{' '}
                    for{' '}
                    <span className="tabular-nums font-semibold">
                      {formatINR(counterpartTx.amount)}
                    </span>{' '}
                    ({formatDateDisplay(counterpartTx.date)} · {dayDiffLabel}).
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {onDismissMatch && (
                      <button
                        type="button"
                        onClick={() => onDismissMatch(possibleMatch.pairKey)}
                        className="rounded-lg border border-amber-400/80 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#B45309] transition hover:bg-amber-50 dark:border-amber-600 dark:bg-[#1E293B] dark:text-amber-200 dark:hover:bg-amber-900/40"
                      >
                        Keep both
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleDeleteManualFromMatch}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#B91C1C] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-red-800 dark:bg-red-600 dark:hover:bg-red-500"
                    >
                      <Trash2 className="h-3 w-3" />
                      Delete manual
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Category Dropdown */}
          <div>
            <label
              htmlFor="tx-detail-category"
              className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[#0F172A] dark:text-slate-100"
            >
              <span className="inline-flex items-center gap-2">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: activeColor }}
                />
                Category
              </span>
              {tx.matchedRuleKeyword && !isLocked && (
                <span className="truncate max-w-[170px] text-[10px] font-medium text-[#64748B] dark:text-slate-400">
                  Rule: {tx.matchedRuleKeyword}
                </span>
              )}
            </label>
            <select
              id="tx-detail-category"
              value={tx.category}
              onChange={(e) => handleCategoryChange(e.target.value)}
              className={`w-full rounded-xl border px-3 py-2.5 text-sm font-medium outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 ${
                isUncat
                  ? 'border-amber-300 bg-[#FEF3C7] text-[#B45309] dark:border-amber-700 dark:bg-amber-900/40 dark:text-amber-200'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100'
              }`}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.name}>
                  {cat.name}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[11px] text-[#64748B] dark:text-slate-400">
              Changing the category automatically locks this row from rule re-runs.
            </p>
          </div>

          {/* Save as Merchant Rule Box */}
          {!isUncat && (
            <div
              className={`rounded-2xl border p-3.5 transition ${
                showRulePrompt
                  ? 'border-[#2563EB]/40 bg-blue-50/70 dark:border-blue-700/70 dark:bg-blue-950/35'
                  : 'border-[#E2E8F0] bg-[#F8FAFC] dark:border-slate-700 dark:bg-[#0F172A]/70'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] dark:text-blue-400">
                <Sparkles className="h-3.5 w-3.5" />
                Save as merchant rule
              </div>
              <p className="mt-1 text-[11px] text-[#64748B] dark:text-slate-400">
                Match transactions containing this keyword and assign{' '}
                <strong className="text-[#0F172A] dark:text-slate-200">
                  {tx.category}
                </strong>
                .
              </p>
              <div className="mt-2.5 space-y-2">
                <input
                  type="text"
                  value={ruleKeyword}
                  onChange={(e) => setRuleKeyword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveRule();
                  }}
                  aria-label="Merchant rule keyword"
                  placeholder="Merchant keyword"
                  className="w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-base font-semibold uppercase text-[#0F172A] outline-none transition focus:border-[#2563EB] focus:ring-2 focus:ring-blue-500/20 sm:text-xs dark:border-slate-700 dark:bg-[#1E293B] dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={handleSaveRule}
                  disabled={!ruleKeyword.trim()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  Apply to all &amp; save rule
                </button>
              </div>
            </div>
          )}

          {/* Notes Editor */}
          <div>
            <label
              htmlFor="tx-detail-notes"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#0F172A] dark:text-slate-100"
            >
              <StickyNote className="h-3.5 w-3.5 text-[#64748B] dark:text-slate-400" />
              Notes
            </label>
            <div className="flex gap-2">
              <input
                id="tx-detail-notes"
                type="text"
                value={noteDraft}
                onChange={(e) => {
                  setNoteDraft(e.target.value);
                  if (noteSaved) setNoteSaved(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveNote();
                }}
                placeholder="Add a personal note..."
                className="flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-base text-[#0F172A] outline-none transition focus:border-[#2563EB] focus:bg-white focus:ring-2 focus:ring-blue-500/20 sm:text-xs dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100 dark:focus:bg-[#0F172A]"
              />
              <button
                type="button"
                onClick={handleSaveNote}
                className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                {noteSaved ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#047857] dark:text-emerald-400" />
                    Saved
                  </>
                ) : (
                  'Save'
                )}
              </button>
            </div>
          </div>

          {/* Lock / Unlock Toggle */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 dark:border-slate-700 dark:bg-[#0F172A]/70">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                  {isLocked ? 'Category is locked' : 'Lock category'}
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#64748B] dark:text-slate-400">
                  Locked rows are skipped whenever you re-run category rules.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleLock(tx.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  isLocked
                    ? 'border-blue-200 bg-blue-50 text-[#2563EB] hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-950'
                    : 'border-[#E2E8F0] bg-white text-[#0F172A] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {isLocked ? (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    Unlock
                  </>
                ) : (
                  <>
                    <LockOpen className="h-3.5 w-3.5" />
                    Lock
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="border-t border-[#E2E8F0] bg-white px-5 py-3.5 dark:border-slate-700 dark:bg-[#1E293B]">
          <div className="flex items-center gap-2.5">
            {tx.source === 'manual' && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditManualTransaction(tx);
                }}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-xs font-semibold text-[#0F172A] transition hover:bg-[#F8FAFC] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Entry
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onDeleteTransaction(tx);
              }}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3 py-2.5 text-xs font-semibold text-[#B91C1C] transition hover:bg-red-100/80 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-400 dark:hover:bg-red-950/60"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Delete
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
