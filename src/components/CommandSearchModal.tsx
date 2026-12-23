import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarPlus,
  Home,
  ListOrdered,
  Search,
  Settings,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { InvestmentHolding, PageId, Transaction } from '../types';
import { formatINR } from '../utils/format';

interface CommandSearchModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: PageId) => void;
  transactions: Transaction[];
  investments: InvestmentHolding[];
}

const PAGE_ITEMS: Array<{ id: PageId; label: string; hint: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', hint: 'Overview & analytics', icon: Home },
  { id: 'monthly', label: 'Entry', hint: 'Log monthly amounts', icon: CalendarPlus },
  { id: 'transactions', label: 'Transactions', hint: 'Full ledger & filters', icon: ListOrdered },
  { id: 'investments', label: 'Invest', hint: 'Stocks, MF & LIC', icon: TrendingUp },
  { id: 'settings', label: 'Settings', hint: 'Categories, backup & data', icon: Settings },
];

export function CommandSearchModal({
  open,
  onClose,
  onNavigate,
  transactions,
  investments,
}: CommandSearchModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(id);
  }, [open]);

  const handleClose = () => {
    setQuery('');
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const trimmed = query.trim().toLowerCase();

  const matchingPages = useMemo(() => {
    if (!trimmed) return PAGE_ITEMS;
    return PAGE_ITEMS.filter(
      (p) =>
        p.label.toLowerCase().includes(trimmed) ||
        p.hint.toLowerCase().includes(trimmed)
    );
  }, [trimmed]);

  const matchingTransactions = useMemo(() => {
    if (!trimmed) return [];
    return transactions
      .filter(
        (tx) =>
          tx.category.toLowerCase().includes(trimmed) ||
          (tx.description && tx.description.toLowerCase().includes(trimmed)) ||
          tx.date.includes(trimmed) ||
          String(tx.amount).includes(trimmed)
      )
      .slice(0, 6);
  }, [trimmed, transactions]);

  const matchingInvestments = useMemo(() => {
    if (!trimmed) return [];
    return investments
      .filter(
        (inv) =>
          inv.name.toLowerCase().includes(trimmed) ||
          inv.kind.toLowerCase().includes(trimmed)
      )
      .slice(0, 4);
  }, [trimmed, investments]);

  if (!open) return null;

  const hasResults =
    matchingPages.length > 0 ||
    matchingTransactions.length > 0 ||
    matchingInvestments.length > 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-bg/80 px-4 pt-16 backdrop-blur-xs sm:pt-24"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
    >
      <div className="card-surface animate-modal w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl">
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-fg-subtle" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, transactions, categories, investments..."
            className="w-full bg-transparent text-sm text-fg placeholder:text-fg-subtle outline-none"
          />
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close search"
            className="rounded-md p-1 text-fg-muted transition-colors duration-150 hover:bg-surface-hover hover:text-fg motion-reduce:transition-none"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2">
          {!hasResults && (
            <p className="px-3 py-8 text-center text-xs text-fg-subtle">
              No matches found for &ldquo;{query}&rdquo;
            </p>
          )}

          {matchingPages.length > 0 && (
            <div className="mb-2">
              <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                Pages
              </div>
              {matchingPages.map((page) => {
                const Icon = page.icon;
                return (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => {
                      onNavigate(page.id);
                      handleClose();
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition-colors duration-150 hover:bg-surface-hover motion-reduce:transition-none"
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 text-fg-muted" />
                      <span className="text-sm font-medium text-fg">
                        {page.label}
                      </span>
                    </span>
                    <span className="text-xs text-fg-subtle">{page.hint}</span>
                  </button>
                );
              })}
            </div>
          )}

          {matchingTransactions.length > 0 && (
            <div className="mb-2">
              <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                Transactions
              </div>
              {matchingTransactions.map((tx) => {
                const isCredit = tx.type === 'CR';
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => {
                      onNavigate('transactions');
                      handleClose();
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-150 hover:bg-surface-hover motion-reduce:transition-none"
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      {isCredit ? (
                        <ArrowDownLeft className="h-4 w-4 shrink-0 text-income" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-expense" />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-fg">
                          {tx.description || tx.category}
                        </span>
                        <span className="tabular-nums block truncate text-[11px] text-fg-subtle">
                          {tx.category} · {tx.date}
                        </span>
                      </span>
                    </span>
                    <span
                      className={`shrink-0 text-xs font-semibold tabular-nums ${
                        isCredit ? 'text-income' : 'text-fg'
                      }`}
                    >
                      {isCredit ? '+' : '-'}
                      {formatINR(tx.amount)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {matchingInvestments.length > 0 && (
            <div>
              <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-subtle">
                Investments
              </div>
              {matchingInvestments.map((inv) => (
                <button
                  key={inv.id}
                  type="button"
                  onClick={() => {
                    onNavigate('investments');
                    handleClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors duration-150 hover:bg-surface-hover motion-reduce:transition-none"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <TrendingUp className="h-4 w-4 shrink-0 text-stocks" />
                    <span className="truncate text-sm font-medium text-fg">
                      {inv.name}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-fg">
                    {formatINR(inv.amount)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
