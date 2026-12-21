import Papa from 'papaparse';
import { UNCATEGORIZED_CATEGORY } from '../data/defaults';
import type {
  CategoryRule,
  CsvColumnMappingPreset,
  PendingImportItem,
  Transaction,
  TransactionType,
} from '../types';
import { extractMerchantKeyword, matchCategoryWithRule } from './categorizer';
import type { KotakParseResult } from './kotakParser';

export interface CsvPreview {
  rows: string[][]; // first up to 40 non-empty rows for mapping preview
  suggestedHeaderRowIndex: number; // auto-detected header row
  headers: string[];
  error?: string;
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function normalizeCell(cell: unknown): string {
  return String(cell ?? '')
    .replace(/\uFEFF/g, '')
    .trim();
}

function normalizeHeader(h: string): string {
  return normalizeCell(h)
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseNonEmptyRows(csvText: string): { rows: string[][]; error?: string } {
  const parsed = Papa.parse<string[]>(csvText, {
    skipEmptyLines: false,
    dynamicTyping: false,
  });

  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    return {
      rows: [],
      error: `Failed to parse CSV: ${parsed.errors[0].message}`,
    };
  }

  const rows: string[][] = [];
  for (const rawRow of parsed.data) {
    if (!Array.isArray(rawRow)) continue;
    const cleaned = rawRow.map((cell) => normalizeCell(cell));
    if (cleaned.some((cell) => cell.length > 0)) {
      rows.push(cleaned);
    }
  }

  return { rows };
}

function scoreHeaderRow(row: string[]): number {
  const nonEmpty = row.filter((c) => c.length > 0);
  if (nonEmpty.length < 3) return -1;

  let score = 0;
  let numericOrDateCells = 0;

  for (const cell of nonEmpty) {
    const h = normalizeHeader(cell);
    if (!h) continue;

    // Penalize rows that look like data (pure currency amounts or dates)
    if (
      /^[₹$€£+\-().,\d\s]+$/.test(cell) ||
      /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/.test(cell)
    ) {
      numericOrDateCells += 1;
      continue;
    }

    if (/\b(date|dt|value dt|txn date|trans date|transaction date)\b/.test(h)) {
      score += 3;
    } else if (
      /\b(narration|description|particulars|remarks|details|transaction remarks|memo)\b/.test(
        h
      )
    ) {
      score += 3;
    } else if (
      /\b(withdrawal|debit|deposit|credit|paid out|paid in|outflow|inflow)\b/.test(h) &&
      !(h.includes('dr') && h.includes('cr'))
    ) {
      score += 3;
    } else if (/\b(amount|amt|balance|bal)\b/.test(h)) {
      score += 2;
    } else if (
      /\b(ref|chq|cheque|utr|instrument)\b/.test(h) ||
      (h.includes('dr') && h.includes('cr'))
    ) {
      score += 2;
    }
  }

  if (numericOrDateCells > nonEmpty.length / 2) {
    return -1;
  }

  return score;
}

function detectHeaderRowIndex(rows: string[][]): number {
  const scanLimit = Math.min(rows.length, 40);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < scanLimit; i++) {
    const score = scoreHeaderRow(rows[i]);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestScore >= 4 ? bestIdx : 0;
}

export function inspectCsvPreview(csvText: string): CsvPreview {
  const { rows, error } = parseNonEmptyRows(csvText);
  if (error) {
    return {
      rows: [],
      suggestedHeaderRowIndex: 0,
      headers: [],
      error,
    };
  }

  if (rows.length === 0) {
    return {
      rows: [],
      suggestedHeaderRowIndex: 0,
      headers: [],
      error: 'CSV file appears to be empty.',
    };
  }

  const previewRows = rows.slice(0, 40);
  const suggestedHeaderRowIndex = detectHeaderRowIndex(previewRows);
  const headers = previewRows[suggestedHeaderRowIndex] ?? [];

  return {
    rows: previewRows,
    suggestedHeaderRowIndex,
    headers,
  };
}

function isDrCrTypeHeader(h: string): boolean {
  if (!h) return false;
  if (
    h === 'dr/cr' ||
    h === 'dr / cr' ||
    h === 'cr/dr' ||
    h === 'cr / dr' ||
    h === 'd/c' ||
    h === 'c/d' ||
    h === 'dr cr' ||
    h === 'cr dr'
  ) {
    return true;
  }
  return (
    h.includes('type') &&
    (h.includes('txn') || h.includes('trans') || h.includes('dr') || h.includes('cr') || h === 'type')
  );
}

export function suggestColumnMapping(
  headers: string[],
  headerRowIndex: number
): Omit<CsvColumnMappingPreset, 'id' | 'name'> {
  const norm = headers.map((h) => normalizeHeader(h));

  let dateColumn = -1;
  let dateScore = 0;
  let descriptionColumn = -1;
  let descScore = 0;
  let refColumn = -1;
  let debitColumn = -1;
  let creditColumn = -1;
  let amountColumn = -1;
  let typeColumn = -1;
  let balanceColumn = -1;

  norm.forEach((h, idx) => {
    if (!h) return;

    // Date column (prefer transaction/txn/value date)
    let curDateScore = 0;
    if (h === 'date' || h === 'txn date' || h === 'transaction date' || h === 'trans date') {
      curDateScore = 5;
    } else if (h.includes('transaction date') || h.includes('txn date') || h.includes('trans date')) {
      curDateScore = 4;
    } else if (h.includes('value date') || h.includes('value dt')) {
      curDateScore = 3;
    } else if (h.includes('date') || /\bdt\b/.test(h)) {
      curDateScore = 2;
    }
    if (curDateScore > dateScore) {
      dateScore = curDateScore;
      dateColumn = idx;
    }

    // Description / narration
    let curDescScore = 0;
    if (
      h === 'description' ||
      h === 'narration' ||
      h === 'particulars' ||
      h === 'transaction remarks' ||
      h === 'remarks'
    ) {
      curDescScore = 5;
    } else if (
      h.includes('narration') ||
      h.includes('description') ||
      h.includes('particulars') ||
      h.includes('remarks')
    ) {
      curDescScore = 4;
    } else if (h.includes('details') || h.includes('memo')) {
      curDescScore = 2;
    }
    if (curDescScore > descScore) {
      descScore = curDescScore;
      descriptionColumn = idx;
    }

    // Ref / Chq / UTR
    if (
      refColumn === -1 &&
      (h.includes('chq') ||
        h.includes('cheque') ||
        h.includes('ref') ||
        h.includes('utr') ||
        h.includes('instrument'))
    ) {
      refColumn = idx;
    }

    // Balance
    if (
      balanceColumn === -1 &&
      !isDrCrTypeHeader(h) &&
      (h.includes('balance') || /\bbal\b/.test(h))
    ) {
      balanceColumn = idx;
    }

    // Debit / Withdrawal column
    if (
      debitColumn === -1 &&
      !isDrCrTypeHeader(h) &&
      !(h.includes('dr') && h.includes('cr')) &&
      (h.includes('withdrawal') ||
        h.includes('debit') ||
        h.includes('paid out') ||
        h.includes('outflow') ||
        /\bdr\s*(amt|amount)\b/.test(h) ||
        h === 'dr')
    ) {
      debitColumn = idx;
    }

    // Credit / Deposit column
    if (
      creditColumn === -1 &&
      !isDrCrTypeHeader(h) &&
      !(h.includes('dr') && h.includes('cr')) &&
      (h.includes('deposit') ||
        h.includes('credit') ||
        h.includes('paid in') ||
        h.includes('inflow') ||
        /\bcr\s*(amt|amount)\b/.test(h) ||
        h === 'cr')
    ) {
      creditColumn = idx;
    }

    // Single amount column
    if (
      amountColumn === -1 &&
      idx !== debitColumn &&
      idx !== creditColumn &&
      !isDrCrTypeHeader(h) &&
      !h.includes('balance') &&
      (h === 'amount' ||
        h === 'amt' ||
        h.includes('transaction amount') ||
        h.includes('txn amount') ||
        h.includes('amount') ||
        /\bamt\b/.test(h))
    ) {
      amountColumn = idx;
    }

    // Dr/Cr type column (prefer first one before balance)
    if (typeColumn === -1 && isDrCrTypeHeader(h)) {
      typeColumn = idx;
    }
  });

  // If separate Debit & Credit columns were found, prefer dual-column mode
  if (debitColumn !== -1 && creditColumn !== -1) {
    amountColumn = -1;
    typeColumn = -1;
  } else if (amountColumn !== -1 && (debitColumn === -1 || creditColumn === -1)) {
    debitColumn = -1;
    creditColumn = -1;
  } else if (debitColumn !== -1 || creditColumn !== -1) {
    amountColumn = -1;
    typeColumn = -1;
  }

  return {
    headerRowIndex,
    dateColumn,
    descriptionColumn,
    refColumn,
    amountColumn,
    typeColumn,
    debitColumn,
    creditColumn,
    balanceColumn,
    dateFormat: 'DMY',
  };
}

function parseSignedAmount(raw: string | undefined): number {
  if (!raw) return NaN;
  let str = String(raw).trim();
  if (!str) return NaN;

  let isNegative = false;
  if (str.startsWith('(') && str.endsWith(')')) {
    isNegative = true;
    str = str.slice(1, -1);
  }

  str = str
    .replace(/^(INR|RS\.?|USD|EUR|GBP)\s*/i, '')
    .replace(/[₹$€£,"\s]/g, '')
    .replace(/^(CR|DR)\.?/i, '')
    .replace(/(CR|DR)\.?$/i, '')
    .trim();

  if (!str) return NaN;

  if (str.startsWith('-')) {
    isNegative = true;
    str = str.slice(1);
  } else if (str.startsWith('+')) {
    str = str.slice(1);
  }

  if (!str || !/^\d*\.?\d+$/.test(str)) return NaN;

  const num = Number.parseFloat(str);
  if (!Number.isFinite(num)) return NaN;
  return isNegative && num !== 0 ? -num : num;
}

function normalizeDrCr(raw: string | undefined): TransactionType | null {
  if (!raw) return null;
  const cleaned = String(raw).trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (cleaned === 'DR' || cleaned === 'DEBIT' || cleaned === 'D' || cleaned === 'WDL' || cleaned === 'WITHDRAWAL') {
    return 'DR';
  }
  if (cleaned === 'CR' || cleaned === 'CREDIT' || cleaned === 'C' || cleaned === 'DEP' || cleaned === 'DEPOSIT') {
    return 'CR';
  }
  return null;
}

function detectEmbeddedDrCr(raw: string | undefined): TransactionType | null {
  if (!raw) return null;
  if (/\bCR\.?$/i.test(raw) || /^CR\.?\b/i.test(raw) || /\bCR\b/i.test(raw)) {
    return 'CR';
  }
  if (/\bDR\.?$/i.test(raw) || /^DR\.?\b/i.test(raw) || /\bDR\b/i.test(raw)) {
    return 'DR';
  }
  return null;
}

function buildValidIsoDate(
  year: number,
  month: number,
  day: number
): { isoDate: string; monthKey: string } | null {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  const y = String(year).padStart(4, '0');
  const m = String(month).padStart(2, '0');
  const dayStr = String(day).padStart(2, '0');
  return {
    isoDate: `${y}-${m}-${dayStr}`,
    monthKey: `${y}-${m}`,
  };
}

function expandTwoDigitYear(yr: number): number {
  if (yr >= 100) return yr;
  return yr >= 70 ? 1900 + yr : 2000 + yr;
}

function parseGenericDate(
  raw: string | undefined,
  dateFormat: CsvColumnMappingPreset['dateFormat']
): { isoDate: string; monthKey: string } | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  // Strip trailing timestamp if present (e.g. "12/05/2026 14:30:00" or "2026-05-12T14:30:00")
  const datePart = trimmed.split(/[T ]+/)[0];

  // Unambiguous ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = datePart.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    return buildValidIsoDate(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3])
    );
  }

  // Named month formats: "05-Jan-2026", "5 Jan 2026", "05/JAN/26"
  const dMonY = trimmed.match(/^(\d{1,2})[\s\-/.]([A-Za-z]{3,9})[\s\-/.,]+(\d{2,4})/);
  if (dMonY) {
    const mon = MONTH_NAME_MAP[dMonY[2].toLowerCase()];
    if (mon) {
      return buildValidIsoDate(
        expandTwoDigitYear(Number(dMonY[3])),
        mon,
        Number(dMonY[1])
      );
    }
  }

  // Named month US format: "Jan 05, 2026"
  const monDY = trimmed.match(/^([A-Za-z]{3,9})[\s\-/.](\d{1,2})[\s,.\-/]+(\d{2,4})/);
  if (monDY) {
    const mon = MONTH_NAME_MAP[monDY[1].toLowerCase()];
    if (mon) {
      return buildValidIsoDate(
        expandTwoDigitYear(Number(monDY[3])),
        mon,
        Number(monDY[2])
      );
    }
  }

  // Numeric separated date according to dateFormat (DMY / MDY / YMD)
  const numMatch = datePart.match(/^(\d{1,4})[-/.](\d{1,2})[-/.](\d{1,4})$/);
  if (!numMatch) return null;

  const p1 = Number(numMatch[1]);
  const p2 = Number(numMatch[2]);
  const p3 = Number(numMatch[3]);

  if (dateFormat === 'YMD') {
    return buildValidIsoDate(expandTwoDigitYear(p1), p2, p3);
  }
  if (dateFormat === 'MDY') {
    return buildValidIsoDate(expandTwoDigitYear(p3), p1, p2);
  }
  // Default: DMY
  return buildValidIsoDate(expandTwoDigitYear(p3), p2, p1);
}

export function buildDeterministicGenericId(
  refNo: string,
  isoDate: string,
  amount: number,
  type: TransactionType,
  balance?: number,
  occurrence = 1
): string {
  const normRef = (refNo || 'NOREF').trim().replace(/\s+/g, '').toUpperCase();
  const normAmt = amount.toFixed(2);
  const balPart =
    balance !== undefined && Number.isFinite(balance)
      ? balance.toFixed(2)
      : 'NOBAL';
  const occPart = occurrence > 1 ? `|#${occurrence}` : '';
  return `bank2|${normRef}|${isoDate}|${normAmt}|${type}|${balPart}${occPart}`;
}

export function parseGenericCSV(
  csvText: string,
  mapping: CsvColumnMappingPreset,
  existingIds: Set<string>,
  rules: CategoryRule[],
  validCategoryNames: Set<string>,
  legacyIds?: Set<string>
): KotakParseResult {
  const emptyResult = (error: string): KotakParseResult => ({
    newTransactions: [],
    reviewItems: [],
    totalValidRows: 0,
    importedCount: 0,
    duplicateCount: 0,
    uncategorizedCount: 0,
    error,
  });

  const hasSingleAmount = mapping.amountColumn >= 0;
  const hasDebitCredit = mapping.debitColumn >= 0 || mapping.creditColumn >= 0;

  if (mapping.dateColumn < 0) {
    return emptyResult('Please select a Date column before importing.');
  }
  if (mapping.descriptionColumn < 0) {
    return emptyResult('Please select a Description / Narration column before importing.');
  }
  if (!hasSingleAmount && !hasDebitCredit) {
    return emptyResult(
      'Please map either a single Amount column or Debit/Credit columns.'
    );
  }

  const { rows, error } = parseNonEmptyRows(csvText);
  if (error) {
    return emptyResult(error);
  }
  if (rows.length === 0) {
    return emptyResult('CSV file appears to be empty.');
  }

  const headerRowIndex =
    mapping.headerRowIndex >= 0
      ? mapping.headerRowIndex
      : detectHeaderRowIndex(rows);

  if (headerRowIndex >= rows.length) {
    return emptyResult('Configured header row is beyond the end of the CSV file.');
  }

  const newTransactions: Transaction[] = [];
  const reviewItems: PendingImportItem[] = [];
  const inFileCounts = new Map<string, number>();

  let totalValidRows = 0;
  let duplicateCount = 0;
  let uncategorizedCount = 0;

  for (let i = headerRowIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.length === 0) continue;

    const rawDate = row[mapping.dateColumn] ?? '';
    const parsedDate = parseGenericDate(rawDate, mapping.dateFormat);
    if (!parsedDate) continue;

    const description = (row[mapping.descriptionColumn] ?? '').trim().replace(/\s+/g, ' ');
    if (!description) continue;

    const refNo = mapping.refColumn >= 0 ? (row[mapping.refColumn] ?? '').trim() : '';

    let amount = NaN;
    let type: TransactionType | null = null;

    if (hasSingleAmount) {
      const rawAmount = row[mapping.amountColumn] ?? '';
      const signed = parseSignedAmount(rawAmount);
      if (!Number.isFinite(signed) || signed === 0) continue;

      amount = Math.abs(signed);

      if (mapping.typeColumn >= 0) {
        type = normalizeDrCr(row[mapping.typeColumn]);
      }
      if (!type) {
        type = detectEmbeddedDrCr(rawAmount);
      }
      if (!type) {
        type = signed < 0 ? 'DR' : 'CR';
      }
    } else {
      const rawDebit = mapping.debitColumn >= 0 ? row[mapping.debitColumn] : '';
      const rawCredit = mapping.creditColumn >= 0 ? row[mapping.creditColumn] : '';

      const debitVal = parseSignedAmount(rawDebit);
      const creditVal = parseSignedAmount(rawCredit);
      const hasDebit = Number.isFinite(debitVal) && Math.abs(debitVal) > 0;
      const hasCredit = Number.isFinite(creditVal) && Math.abs(creditVal) > 0;

      if (hasDebit && !hasCredit) {
        amount = Math.abs(debitVal);
        type = 'DR';
      } else if (hasCredit && !hasDebit) {
        amount = Math.abs(creditVal);
        type = 'CR';
      } else if (hasDebit && hasCredit) {
        // Rare edge case where both columns contain numbers; pick the larger non-zero amount
        if (Math.abs(debitVal) >= Math.abs(creditVal)) {
          amount = Math.abs(debitVal);
          type = 'DR';
        } else {
          amount = Math.abs(creditVal);
          type = 'CR';
        }
      } else {
        continue;
      }
    }

    if (!type || !Number.isFinite(amount) || amount <= 0) continue;

    let balance: number | undefined;
    let balanceType: TransactionType | undefined;
    if (mapping.balanceColumn >= 0) {
      const rawBal = row[mapping.balanceColumn] ?? '';
      const parsedBal = parseSignedAmount(rawBal);
      if (Number.isFinite(parsedBal)) {
        balance = Math.abs(parsedBal);
        balanceType =
          detectEmbeddedDrCr(rawBal) ?? (parsedBal < 0 ? 'DR' : undefined);
      }
    }

    const baseId = buildDeterministicGenericId(
      refNo,
      parsedDate.isoDate,
      amount,
      type,
      balance,
      1
    );
    const occ = (inFileCounts.get(baseId) ?? 0) + 1;
    inFileCounts.set(baseId, occ);

    const txId = buildDeterministicGenericId(
      refNo,
      parsedDate.isoDate,
      amount,
      type,
      balance,
      occ
    );

    totalValidRows += 1;

    if (existingIds.has(txId) || (legacyIds && legacyIds.has(txId))) {
      duplicateCount += 1;
      continue;
    }

    const merchant = extractMerchantKeyword(description) || description.slice(0, 32);
    const matched = matchCategoryWithRule(
      description,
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
      id: txId,
      date: parsedDate.isoDate,
      transactionDate: rawDate.trim(),
      monthKey: parsedDate.monthKey,
      description,
      merchant,
      refNo,
      amount,
      type,
      balance,
      balanceType,
      category,
      source: 'kotak_csv',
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
