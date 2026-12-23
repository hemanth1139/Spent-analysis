import {
  DEFAULT_CATEGORIES,
  DEFAULT_INVESTMENTS,
  DEFAULT_SETTINGS,
  ensureCategoryStructure,
  getCategoryDirection,
} from '../data/defaults';
import type {
  AppSettings,
  CategoryDef,
  InvestmentHolding,
  Transaction,
  TransactionType,
} from '../types';

export interface LoadedRemoteData {
  transactions: Transaction[];
  categories: CategoryDef[];
  investments: InvestmentHolding[];
  settings: AppSettings;
}

export async function fetchAllDataFromServer(): Promise<LoadedRemoteData | null> {
  const res = await fetch('/api/data', { credentials: 'same-origin' });
  if (!res.ok) {
    throw new Error(`Failed to load data (${res.status})`);
  }
  const raw = (await res.json()) as {
    transactions?: Transaction[];
    categories?: CategoryDef[];
    investments?: InvestmentHolding[] | null;
    settings?: Partial<AppSettings>;
    hasRemoteSettings?: boolean;
  };

  const categories = ensureCategoryStructure(
    Array.isArray(raw.categories) && raw.categories.length > 0
      ? raw.categories
      : DEFAULT_CATEGORIES
  );

  const investments = Array.isArray(raw.investments)
    ? raw.investments
    : DEFAULT_INVESTMENTS;

  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...(raw.settings ?? {}),
  };

  return {
    transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
    categories,
    investments,
    settings,
  };
}

export function buildExtraPayload(
  settings: AppSettings,
  investments: InvestmentHolding[],
  categories: CategoryDef[]
): Record<string, unknown> {
  const hiddenCategoryIds = categories.filter((c) => c.hidden).map((c) => c.id);
  const excludeFromSpendCategoryIds = categories
    .filter((c) => c.excludeFromSpend)
    .map((c) => c.id);
  const categoryDirections: Record<string, TransactionType> = {};
  for (const c of categories) {
    categoryDirections[c.id] = getCategoryDirection(c);
  }
  return {
    investments,
    hiddenCategoryIds,
    excludeFromSpendCategoryIds,
    includeWealthInSpent: settings.includeWealthInSpent === true,
    categoryDirections,
    ledgerWipeV1: true,
  };
}

export async function postDataAction(payload: Record<string, unknown>): Promise<void> {
  const res = await fetch('/api/data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `Sync failed (${res.status})`);
  }
}
