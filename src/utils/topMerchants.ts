import type { Transaction } from '../types';

export interface TopMerchantEntry {
  merchant: string;
  category: string; // most frequent category for this merchant
  totalAmount: number;
  count: number;
  avgAmount: number;
  sharePercent: number; // share of total debit spend in input slice
}

interface MerchantAccumulator {
  displayName: string;
  totalAmount: number;
  count: number;
  categoryStats: Map<string, { count: number; total: number }>;
}

export function computeTopMerchants(
  transactions: Transaction[],
  options?: { excludeCategories?: Set<string>; limit?: number }
): TopMerchantEntry[] {
  const excludeCategories = options?.excludeCategories;
  const limit = options?.limit ?? 8;

  if (limit <= 0) return [];

  const buckets = new Map<string, MerchantAccumulator>();
  let totalDebitSpend = 0;

  for (const tx of transactions) {
    if (tx.type !== 'DR') continue;
    if (excludeCategories?.has(tx.category)) continue;
    if (!Number.isFinite(tx.amount) || tx.amount <= 0) continue;

    const displayName =
      tx.merchant.trim() || tx.description.trim().slice(0, 32);
    if (!displayName) continue;

    const key = displayName.toUpperCase();
    totalDebitSpend += tx.amount;

    let acc = buckets.get(key);
    if (!acc) {
      acc = {
        displayName,
        totalAmount: 0,
        count: 0,
        categoryStats: new Map(),
      };
      buckets.set(key, acc);
    }

    acc.totalAmount += tx.amount;
    acc.count += 1;

    const catStat = acc.categoryStats.get(tx.category);
    if (catStat) {
      catStat.count += 1;
      catStat.total += tx.amount;
    } else {
      acc.categoryStats.set(tx.category, { count: 1, total: tx.amount });
    }
  }

  const entries: TopMerchantEntry[] = [];

  for (const acc of buckets.values()) {
    let bestCategory = '';
    let bestCount = -1;
    let bestTotal = -1;

    for (const [cat, stat] of acc.categoryStats.entries()) {
      if (
        stat.count > bestCount ||
        (stat.count === bestCount && stat.total > bestTotal) ||
        (stat.count === bestCount &&
          stat.total === bestTotal &&
          cat.localeCompare(bestCategory) < 0)
      ) {
        bestCategory = cat;
        bestCount = stat.count;
        bestTotal = stat.total;
      }
    }

    const totalAmount = Math.round(acc.totalAmount * 100) / 100;
    const avgAmount = Math.round((acc.totalAmount / acc.count) * 100) / 100;
    const sharePercent =
      totalDebitSpend > 0
        ? Math.round((acc.totalAmount / totalDebitSpend) * 10000) / 100
        : 0;

    entries.push({
      merchant: acc.displayName,
      category: bestCategory,
      totalAmount,
      count: acc.count,
      avgAmount,
      sharePercent,
    });
  }

  return entries
    .sort((a, b) => {
      if (b.totalAmount !== a.totalAmount) return b.totalAmount - a.totalAmount;
      if (b.count !== a.count) return b.count - a.count;
      return a.merchant.localeCompare(b.merchant);
    })
    .slice(0, limit);
}
