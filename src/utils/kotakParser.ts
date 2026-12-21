import Papa from 'papaparse';
import { UNCATEGORIZED_CATEGORY } from '../data/defaults';
import type {
  CategoryRule,
  PendingImportItem,
  Transaction,
  TransactionType,
} from '../types';
import { extractMerchantKeyword, matchCategoryWithRule } from './categorizer';

export interface KotakParseResult {
  newTransactions: Transaction[];
  reviewItems: PendingImportItem[];
  totalValidRows: number;
  importedCount: number;
  duplicateCount: number;
  uncategorizedCount: number;
  error?: string;
}

/**
 * Strip commas, quotes, currency symbols, and whitespace to parse a number safely.
 */
function parseAmount(raw: string | undefined): number {
  if (!raw) return NaN;
  const cleaned = String(raw)
    .replace(/[₹,\s"]/g, '')
    .replace(/^(CR|DR)\.?/i, '')
    .replace(/(CR|DR)\.?$/i, '')
    .trim();
  if (!cleaned) return NaN;
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? Math.abs(num) : NaN;
}

/**
 * Parse DD-MM-YYYY (with optional time) or DD/MM/YYYY into ISO YYYY-MM-DD.
 */
function parseKotakDate(raw: string | undefined): { isoDate: string; monthKey: string } | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  // Match DD-MM-YYYY or DD/MM/YYYY optionally followed by space and time
  const match = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (match) {
    const day = match[1].padStart(2, '0');
    const month = match[2].padStart(2, '0');
    const year = match[3];
    const dNum = Number(day);
    const mNum = Number(month);
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return {
        isoDate: `${year}-${month}-${day}`,
        monthKey: `${year}-${month}`,
      };
    }
  }
  // Fallback if already ISO YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return {
      isoDate: `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`,
      monthKey: `${isoMatch[1]}-${isoMatch[2]}`,
    };
  }
  return null;
}

function normalizeDrCr(raw: string | undefined): TransactionType | null {
  if (!raw) return null;
  const cleaned = String(raw).trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (cleaned === 'DR' || cleaned === 'DEBIT' || cleaned === 'D') return 'DR';
  if (cleaned === 'CR' || cleaned === 'CREDIT' || cleaned === 'C') return 'CR';
  return null;
}

/**
 * Legacy v1 deterministic unique ID for Kotak CSV (kept for migration/backward dedup):
 * Chq /Ref No. + Transaction Date + Amount + Dr / Cr
 */
export function buildLegacyKotakId(
  refNo: string,
  transactionDate: string,
  amount: number,
  type: TransactionType
): string {
  const normRef = (refNo || 'NOREF').trim().replace(/\s+/g, '').toUpperCase();
  const normDate = (transactionDate || '').trim().replace(/\s+/g, ' ');
  const normAmt = amount.toFixed(2);
  return `kotak|${normRef}|${normDate}|${normAmt}|${type}`;
}

/**
 * Alias retained for compatibility with pre-v2 callers.
 */
export const buildDeterministicKotakId = buildLegacyKotakId;

/**
 * v2 deterministic unique ID for Kotak CSV duplicate protection:
 * Includes running balance (when present) and within-file occurrence index (>1)
 * so two identical blank-ref same-day rows are never wrongly collapsed.
 */
export function buildDeterministicKotakIdV2(
  refNo: string,
  transactionDate: string,
  amount: number,
  type: TransactionType,
  balance?: number,
  balanceType?: TransactionType,
  occurrence = 1
): string {
  const normRef = (refNo || 'NOREF').trim().replace(/\s+/g, '').toUpperCase();
  const normDate = (transactionDate || '').trim().replace(/\s+/g, ' ');
  const normAmt = amount.toFixed(2);
  const balPart =
    balance !== undefined && Number.isFinite(balance)
      ? `${balance.toFixed(2)}${balanceType ?? ''}`
      : 'NOBAL';
  const occPart = occurrence > 1 ? `|#${occurrence}` : '';
  return `kotak2|${normRef}|${normDate}|${normAmt}|${type}|${balPart}${occPart}`;
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/\uFEFF/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseKotakCSV(
  csvText: string,
  existingIds: Set<string>,
  rules: CategoryRule[],
  validCategoryNames: Set<string>,
  legacyIds?: Set<string>
): KotakParseResult {
  const parsed = Papa.parse<string[]>(csvText, {
    skipEmptyLines: false,
    dynamicTyping: false,
  });

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    return {
      newTransactions: [],
      reviewItems: [],
      totalValidRows: 0,
      importedCount: 0,
      duplicateCount: 0,
      uncategorizedCount: 0,
      error: `Failed to parse CSV: ${parsed.errors[0].message}`,
    };
  }

  const rows = parsed.data;

  // Locate header row starting with "Sl. No." (Kotak normally has 13 metadata rows before it)
  let headerRowIndex = -1;
  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length === 0) continue;
    const firstCell = normalizeHeader(String(row[0] ?? ''));
    if (
      firstCell === 'sl. no.' ||
      firstCell === 'sl. no' ||
      firstCell === 'sl no.' ||
      firstCell === 'sl no' ||
      firstCell.startsWith('sl. no')
    ) {
      headerRowIndex = i;
      break;
    }
  }

  if (headerRowIndex === -1) {
    return {
      newTransactions: [],
      reviewItems: [],
      totalValidRows: 0,
      importedCount: 0,
      duplicateCount: 0,
      uncategorizedCount: 0,
      error:
        'Could not find the Kotak 811 header row starting with "Sl. No.". Please verify this is a valid Kotak bank statement CSV export.',
    };
  }

  const headerRow = rows[headerRowIndex].map((cell) => normalizeHeader(String(cell ?? '')));

  // Map column indices dynamically (handles duplicate "Dr / Cr" columns for Amount & Balance)
  let slNoIdx = -1;
  let txDateIdx = -1;
  let valueDateIdx = -1;
  let descIdx = -1;
  let refIdx = -1;
  let amountIdx = -1;
  let drCrIdx = -1;
  let balanceIdx = -1;
  let balanceDrCrIdx = -1;

  headerRow.forEach((col, idx) => {
    if (slNoIdx === -1 && col.startsWith('sl')) {
      slNoIdx = idx;
    } else if (txDateIdx === -1 && col.includes('transaction date')) {
      txDateIdx = idx;
    } else if (valueDateIdx === -1 && col.includes('value date')) {
      valueDateIdx = idx;
    } else if (descIdx === -1 && (col.includes('description') || col.includes('particulars') || col.includes('narration'))) {
      descIdx = idx;
    } else if (refIdx === -1 && (col.includes('chq') || col.includes('ref'))) {
      refIdx = idx;
    } else if (amountIdx === -1 && col === 'amount') {
      amountIdx = idx;
    } else if (col.includes('dr') && col.includes('cr')) {
      if (amountIdx !== -1 && balanceIdx === -1 && drCrIdx === -1) {
        drCrIdx = idx;
      } else if (balanceIdx !== -1 && balanceDrCrIdx === -1) {
        balanceDrCrIdx = idx;
      } else if (drCrIdx === -1) {
        drCrIdx = idx;
      }
    } else if (balanceIdx === -1 && col.includes('balance')) {
      balanceIdx = idx;
    }
  });

  // Fallback to standard Kotak 811 column positions if names varied slightly
  if (slNoIdx === -1) slNoIdx = 0;
  if (txDateIdx === -1) txDateIdx = 1;
  if (valueDateIdx === -1) valueDateIdx = 2;
  if (descIdx === -1) descIdx = 3;
  if (refIdx === -1) refIdx = 4;
  if (amountIdx === -1) amountIdx = 5;
  if (drCrIdx === -1) drCrIdx = 6;
  if (balanceIdx === -1) balanceIdx = 7;
  if (balanceDrCrIdx === -1 && headerRow.length > 8) balanceDrCrIdx = 8;

  interface ParsedCandidate {
    slNo: number;
    rawTxDate: string;
    isoDate: string;
    monthKey: string;
    description: string;
    refNo: string;
    amount: number;
    type: TransactionType;
    balance?: number;
    balanceType?: TransactionType;
    v2Id: string;
    v1Id: string;
    isDuplicate: boolean;
  }

  const candidates: ParsedCandidate[] = [];
  const inFileCounts = new Map<string, number>();

  for (let i = headerRowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length < 4) continue;

    // Ignore footer/summary rows where Sl. No. is not a valid positive integer
    const rawSlNo = String(row[slNoIdx] ?? '').trim();
    if (!/^\d+$/.test(rawSlNo)) continue;
    const slNo = Number.parseInt(rawSlNo, 10);
    if (!Number.isFinite(slNo) || slNo <= 0) continue;

    const rawTxDate = String(row[txDateIdx] ?? '').trim();
    const rawValueDate = String(row[valueDateIdx] ?? '').trim();
    const description = String(row[descIdx] ?? '').trim().replace(/\s+/g, ' ');
    const refNo = String(row[refIdx] ?? '').trim();
    const rawAmount = String(row[amountIdx] ?? '').trim();
    const rawDrCr = String(row[drCrIdx] ?? '').trim();
    const rawBalance = balanceIdx >= 0 ? String(row[balanceIdx] ?? '').trim() : '';
    const rawBalanceDrCr =
      balanceDrCrIdx >= 0 ? String(row[balanceDrCrIdx] ?? '').trim() : '';

    const amount = parseAmount(rawAmount);
    if (!Number.isFinite(amount)) continue;

    // Determine DR/CR from Dr / Cr column or embedded suffix on Amount
    let type = normalizeDrCr(rawDrCr);
    if (!type) {
      if (/\bCR\b/i.test(rawAmount) || /CR\.?$/i.test(rawAmount)) type = 'CR';
      else if (/\bDR\b/i.test(rawAmount) || /DR\.?$/i.test(rawAmount)) type = 'DR';
    }
    if (!type) continue;

    // Parse Value Date (DD-MM-YYYY) -> ISO YYYY-MM-DD, fallback to Transaction Date
    const parsedDate = parseKotakDate(rawValueDate) ?? parseKotakDate(rawTxDate);
    if (!parsedDate) continue;

    const balanceVal = parseAmount(rawBalance);
    const balance = Number.isFinite(balanceVal) ? balanceVal : undefined;
    const balanceType = normalizeDrCr(rawBalanceDrCr) ?? undefined;

    const idDate = rawTxDate || rawValueDate;
    const baseV2Id = buildDeterministicKotakIdV2(
      refNo,
      idDate,
      amount,
      type,
      balance,
      balanceType,
      1
    );
    const occ = (inFileCounts.get(baseV2Id) ?? 0) + 1;
    inFileCounts.set(baseV2Id, occ);

    const v2Id = buildDeterministicKotakIdV2(
      refNo,
      idDate,
      amount,
      type,
      balance,
      balanceType,
      occ
    );
    const v1Id = buildLegacyKotakId(refNo, idDate, amount, type);

    candidates.push({
      slNo,
      rawTxDate,
      isoDate: parsedDate.isoDate,
      monthKey: parsedDate.monthKey,
      description,
      refNo,
      amount,
      type,
      balance,
      balanceType,
      v2Id,
      v1Id,
      isDuplicate: false,
    });
  }

  // Track legacy v1 IDs so each legacy ID can match at most once and never
  // swallows a newly added row with the same blank-ref/date/amount/type.
  const remainingLegacyCounts = new Map<string, number>();
  const addLegacyId = (id: string) => {
    if (!id.startsWith('kotak|')) return;
    remainingLegacyCounts.set(id, (remainingLegacyCounts.get(id) ?? 0) + 1);
  };
  const addedLegacyKeys = new Set<string>();
  for (const id of existingIds) {
    if (id.startsWith('kotak|') && !addedLegacyKeys.has(id)) {
      addedLegacyKeys.add(id);
      addLegacyId(id);
    }
  }
  if (legacyIds) {
    for (const id of legacyIds) {
      if (id.startsWith('kotak|') && !addedLegacyKeys.has(id)) {
        addedLegacyKeys.add(id);
        addLegacyId(id);
      }
    }
  }

  // Pass 1: exact v2 ID matches consume any paired legacy v1 ID count.
  for (const c of candidates) {
    if (existingIds.has(c.v2Id)) {
      c.isDuplicate = true;
      const count = remainingLegacyCounts.get(c.v1Id) ?? 0;
      if (count > 0) {
        remainingLegacyCounts.set(c.v1Id, count - 1);
      }
    }
  }

  // Pass 2: fallback legacy v1 ID match only for unmatched rows.
  for (const c of candidates) {
    if (c.isDuplicate) continue;
    const count = remainingLegacyCounts.get(c.v1Id) ?? 0;
    if (count > 0) {
      remainingLegacyCounts.set(c.v1Id, count - 1);
      c.isDuplicate = true;
    }
  }

  const newTransactions: Transaction[] = [];
  const reviewItems: PendingImportItem[] = [];
  const totalValidRows = candidates.length;
  let duplicateCount = 0;
  let uncategorizedCount = 0;

  for (const c of candidates) {
    if (c.isDuplicate) {
      duplicateCount += 1;
      continue;
    }

    const merchant = extractMerchantKeyword(c.description) || c.description.slice(0, 32);
    const matched = matchCategoryWithRule(
      c.description,
      merchant,
      rules,
      validCategoryNames
    );
    const category = matched.category;
    const isUncategorized = category === UNCATEGORIZED_CATEGORY;

    if (isUncategorized) {
      uncategorizedCount += 1;
    }

    const tx: Transaction = {
      id: c.v2Id,
      date: c.isoDate,
      transactionDate: c.rawTxDate,
      monthKey: c.monthKey,
      slNo: c.slNo,
      description: c.description,
      merchant,
      refNo: c.refNo,
      amount: c.amount,
      type: c.type,
      balance: c.balance,
      balanceType: c.balanceType,
      category,
      source: 'kotak_csv',
      paymentMode: 'UPI',
      matchedRuleKeyword: matched.rule?.keyword,
      createdAt: new Date().toISOString(),
    };

    newTransactions.push(tx);
    reviewItems.push({
      transaction: tx,
      matchedRuleId: matched.rule?.id ?? null,
      matchedRuleKeyword: matched.rule?.keyword ?? null,
      suggestedCategory: category,
      accepted: false,
      isUncategorized,
    });
  }

  return {
    newTransactions,
    reviewItems,
    totalValidRows,
    importedCount: newTransactions.length,
    duplicateCount,
    uncategorizedCount,
  };
}
