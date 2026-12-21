import type { Transaction } from '../types';
import { getTodayISO } from './format';

export type RecurrenceFrequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';

export interface RecurringPayment {
  id: string;
  merchant: string;
  category: string;
  frequency: RecurrenceFrequency;
  avgAmount: number;
  lastAmount: number;
  lastDate: string; // ISO YYYY-MM-DD
  expectedNextDate: string; // ISO YYYY-MM-DD
  occurrences: number;
  isDueSoon: boolean; // within next 7 days (or slightly overdue up to 5 days)
  isOverdue: boolean;
}

const GENERIC_MERCHANT_KEYS = new Set([
  'UPI',
  'NEFT',
  'IMPS',
  'RTGS',
  'POS',
  'ACH',
  'BIL',
  'MMT',
  'NACH',
  'ECS',
  'ATM',
  'ATL/',
  'CASH',
  'TRANSFER',
  'PAYMENT',
  'PAY',
  'UNKNOWN',
  'OTHER',
  'N/A',
  'NA',
  'SELF',
  'VARIOUS',
  'MISC',
  'REF',
  'TXN',
  'BANK',
  'DEBIT',
  'CREDIT',
  'DR',
  'CR',
]);

interface CadenceSpec {
  frequency: RecurrenceFrequency;
  minMedianGap: number;
  maxMedianGap: number;
  minGapTolerance: number;
  maxGapTolerance: number;
  expectedIntervalDays: number;
}

const CADENCE_SPECS: CadenceSpec[] = [
  {
    frequency: 'weekly',
    minMedianGap: 5,
    maxMedianGap: 9,
    minGapTolerance: 4,
    maxGapTolerance: 12,
    expectedIntervalDays: 7,
  },
  {
    frequency: 'monthly',
    minMedianGap: 24,
    maxMedianGap: 38,
    minGapTolerance: 20,
    maxGapTolerance: 45,
    expectedIntervalDays: 30.4375,
  },
  {
    frequency: 'quarterly',
    minMedianGap: 80,
    maxMedianGap: 102,
    minGapTolerance: 70,
    maxGapTolerance: 115,
    expectedIntervalDays: 91.25,
  },
  {
    frequency: 'yearly',
    minMedianGap: 345,
    maxMedianGap: 385,
    minGapTolerance: 330,
    maxGapTolerance: 405,
    expectedIntervalDays: 365.25,
  },
];

function parseISODate(iso: string): { year: number; month: number; day: number } | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return { year: y, month: m, day: d };
}

function toUTCMs(iso: string): number {
  const parts = parseISODate(iso);
  if (!parts) return NaN;
  return Date.UTC(parts.year, parts.month - 1, parts.day);
}

function diffDays(fromIso: string, toIso: string): number {
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((toUTCMs(toIso) - toUTCMs(fromIso)) / msPerDay);
}

function formatISODate(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function addMonthsClamped(iso: string, monthsToAdd: number): string {
  const parts = parseISODate(iso);
  if (!parts) return iso;
  const totalMonths = parts.year * 12 + (parts.month - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  return formatISODate(targetYear, targetMonth, Math.min(parts.day, maxDay));
}

function addCadence(iso: string, frequency: RecurrenceFrequency): string {
  if (frequency === 'weekly') {
    const ms = toUTCMs(iso) + 7 * 24 * 60 * 60 * 1000;
    const d = new Date(ms);
    return formatISODate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  if (frequency === 'monthly') {
    return addMonthsClamped(iso, 1);
  }
  if (frequency === 'quarterly') {
    return addMonthsClamped(iso, 3);
  }
  return addMonthsClamped(iso, 12);
}

function computeMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function isAmountConsistent(amounts: number[]): boolean {
  if (amounts.length < 2) return false;
  const median = computeMedian(amounts);
  if (median <= 0) return false;

  if (amounts.length === 2) {
    const [a, b] = amounts;
    const maxVal = Math.max(a, b);
    return maxVal > 0 && Math.abs(a - b) / maxVal <= 0.35;
  }

  const maxDevRatio = Math.max(...amounts.map((v) => Math.abs(v - median) / median));
  if (maxDevRatio <= 0.35) return true;

  const mean = amounts.reduce((sum, v) => sum + v, 0) / amounts.length;
  if (mean <= 0) return false;
  const variance =
    amounts.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) / amounts.length;
  const cv = Math.sqrt(variance) / mean;
  return cv <= 0.3;
}

function pickPrimaryCategory(txs: Transaction[]): string {
  const counts = new Map<string, number>();
  for (const tx of txs) {
    counts.set(tx.category, (counts.get(tx.category) ?? 0) + 1);
  }
  let bestCategory = txs[txs.length - 1].category;
  let bestCount = -1;
  // Iterate newest-first so ties break in favor of the most recent category
  for (let i = txs.length - 1; i >= 0; i--) {
    const cat = txs[i].category;
    const count = counts.get(cat) ?? 0;
    if (count > bestCount) {
      bestCount = count;
      bestCategory = cat;
    }
  }
  return bestCategory;
}

export function detectRecurringPayments(
  transactions: Transaction[],
  options?: { excludeCategories?: Set<string>; referenceDate?: string }
): RecurringPayment[] {
  const excludeCategories = options?.excludeCategories;
  const rawRefDate = options?.referenceDate;
  const referenceDate =
    rawRefDate && parseISODate(rawRefDate) ? rawRefDate : getTodayISO();

  const grouped = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    if (tx.type !== 'DR') continue;
    if (excludeCategories?.has(tx.category)) continue;
    if (!Number.isFinite(tx.amount) || tx.amount <= 0) continue;
    if (!parseISODate(tx.date)) continue;

    const key = (tx.merchant || '').trim().toUpperCase();
    if (!key || key.length < 2 || GENERIC_MERCHANT_KEYS.has(key)) continue;

    const bucket = grouped.get(key);
    if (bucket) {
      bucket.push(tx);
    } else {
      grouped.set(key, [tx]);
    }
  }

  const results: RecurringPayment[] = [];

  for (const [merchantKey, txs] of grouped.entries()) {
    const sorted = [...txs].sort((a, b) => a.date.localeCompare(b.date));
    const overallMedian = computeMedian(sorted.map((t) => t.amount));

    // Dedupe same-day duplicate charges so 0-day gaps do not skew cadence
    const byDate = new Map<string, Transaction[]>();
    for (const tx of sorted) {
      const list = byDate.get(tx.date);
      if (list) {
        list.push(tx);
      } else {
        byDate.set(tx.date, [tx]);
      }
    }

    const uniqueDates = Array.from(byDate.keys()).sort();
    if (uniqueDates.length < 2) continue;

    const representativeTxs: Transaction[] = uniqueDates.map((date) => {
      const dayTxs = byDate.get(date)!;
      if (dayTxs.length === 1) return dayTxs[0];
      // Pick the charge closest to this merchant's overall median amount
      return dayTxs.reduce((best, curr) =>
        Math.abs(curr.amount - overallMedian) < Math.abs(best.amount - overallMedian)
          ? curr
          : best
      );
    });

    const gaps: number[] = [];
    for (let i = 1; i < uniqueDates.length; i++) {
      gaps.push(diffDays(uniqueDates[i - 1], uniqueDates[i]));
    }

    const medianGap = computeMedian(gaps);
    const cadence = CADENCE_SPECS.find(
      (spec) => medianGap >= spec.minMedianGap && medianGap <= spec.maxMedianGap
    );
    if (!cadence) continue;

    // Ensure intervals are reasonably consistent with the matched cadence
    const inRangeCount = gaps.filter(
      (g) => g >= cadence.minGapTolerance && g <= cadence.maxGapTolerance
    ).length;
    if (inRangeCount / gaps.length < 0.6) continue;

    const amounts = representativeTxs.map((t) => t.amount);
    if (!isAmountConsistent(amounts)) continue;

    const lastTx = representativeTxs[representativeTxs.length - 1];
    const lastDate = lastTx.date;

    // Skip stale recurring charges (> 2.5x expected interval ago)
    const daysSinceLast = diffDays(lastDate, referenceDate);
    if (daysSinceLast > cadence.expectedIntervalDays * 2.5) continue;

    const expectedNextDate = addCadence(lastDate, cadence.frequency);
    const daysUntilNext = diffDays(referenceDate, expectedNextDate);

    const avgAmount =
      Math.round((amounts.reduce((sum, v) => sum + v, 0) / amounts.length) * 100) /
      100;

    results.push({
      id: `rec|${merchantKey}|${cadence.frequency}`,
      merchant: lastTx.merchant.trim(),
      category: pickPrimaryCategory(representativeTxs),
      frequency: cadence.frequency,
      avgAmount,
      lastAmount: lastTx.amount,
      lastDate,
      expectedNextDate,
      occurrences: uniqueDates.length,
      isDueSoon: daysUntilNext >= -5 && daysUntilNext <= 7,
      isOverdue: daysUntilNext < 0,
    });
  }

  return results.sort((a, b) => {
    const dateCmp = a.expectedNextDate.localeCompare(b.expectedNextDate);
    if (dateCmp !== 0) return dateCmp;
    if (b.avgAmount !== a.avgAmount) return b.avgAmount - a.avgAmount;
    return a.merchant.localeCompare(b.merchant);
  });
}
