import { UNCATEGORIZED_CATEGORY } from '../data/defaults';
import type { CategoryRule, Transaction } from '../types';

const GENERIC_TOKENS = new Set([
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
  'MB',
  'IB',
  'PCD',
  'TXN',
  'CR',
  'DR',
  'PAYMENT',
  'PAY',
  'TRANSFER',
  'SENT',
  'FROM',
  'TO',
  'USING',
  'PAYTM',
  'PHONEPE',
  'GPAY',
  'GOOGLEPAY',
  'BHARATPE',
  'YESBANK',
  'ICICI',
  'HDFC',
  'SBI',
  'AXIS',
  'KOTAK',
  'OKAXIS',
  'OKICICI',
  'OKHDFCBANK',
  'OKSBI',
  'YBL',
  'IBL',
  'AXL',
  'ORDER',
  'PURCHASE',
  'REF',
  'NO',
  'INB',
  'REV',
  'RET',
  'CHQ',
  'CLG',
  'ECS',
]);

/**
 * Check whether a single rule matches a transaction's description or merchant.
 * Evaluated case-insensitively. Preserves intentional whitespace in rule keywords
 * (e.g. "NSE " avoids matching "EXPENSE" or "LICENSE").
 * For very short alphanumeric keywords (<= 2 chars like "VI"), enforces word
 * boundaries so "VI" matches "UPI/VI/..." or "VI PREPAID" without matching "SERVICE".
 */
export function ruleMatchesTransaction(
  rule: CategoryRule,
  description: string,
  merchant?: string
): boolean {
  if (!rule.keyword || rule.keyword.length === 0) return false;
  const kw = rule.keyword.toLowerCase();
  const desc = (description || '').toLowerCase();
  const merch = (merchant || '').toLowerCase();

  const trimmed = kw.trim();
  if (trimmed.length > 0 && trimmed.length <= 2 && /^[a-z0-9]+$/i.test(trimmed)) {
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const boundaryRegex = new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'i');
    return boundaryRegex.test(desc) || boundaryRegex.test(merch);
  }

  return desc.includes(kw) || merch.includes(kw);
}

/**
 * Finds the first matching rule (respecting rule priority order) and returns
 * both the resolved category and the matching rule (or null).
 */
export function matchCategoryWithRule(
  description: string,
  merchant: string,
  rules: CategoryRule[],
  validCategoryNames?: Set<string>
): { category: string; rule: CategoryRule | null } {
  for (const rule of rules) {
    if (
      validCategoryNames &&
      rule.category &&
      !validCategoryNames.has(rule.category)
    ) {
      continue;
    }
    if (ruleMatchesTransaction(rule, description, merchant)) {
      return {
        category: rule.category || UNCATEGORIZED_CATEGORY,
        rule,
      };
    }
  }
  return { category: UNCATEGORIZED_CATEGORY, rule: null };
}

/**
 * Finds the first matching rule (respecting rule priority order).
 */
export function matchCategory(
  description: string,
  merchant: string,
  rules: CategoryRule[],
  validCategoryNames?: Set<string>
): string {
  return matchCategoryWithRule(description, merchant, rules, validCategoryNames)
    .category;
}

/**
 * Extracts a human-readable merchant / keyword suggestion from a Kotak bank description.
 * Examples:
 *  - "UPI/KRISHNAVENI/432112345678/Grocery" -> "KRISHNAVENI"
 *  - "UPI/SWIGGY LIMITED/432198765/order" -> "SWIGGY LIMITED"
 *  - "NEFT/DEEPA DURAIR/KKBK12345/Home" -> "DEEPA DURAIR"
 *  - "POS 4111XX1234 LAPZONE CHENNAI" -> "LAPZONE CHENNAI"
 *  - "ATL/2105/AXIS BANK ATM/CHENNAI" -> "ATL/"
 *  - "BBPS/LIC OF INDIA/9912345" -> "LIC OF INDIA"
 */
export function extractMerchantKeyword(description: string): string {
  const raw = (description || '').trim();
  if (!raw) return '';

  const upper = raw.toUpperCase();

  // Special Kotak prefixes worth capturing cleanly
  if (upper.startsWith('ATL/')) {
    return 'ATL/';
  }
  if (upper.includes('811 SUPER PROGRAM')) {
    return '811 SUPER PROGRAM';
  }
  if (upper.includes('DEBIT CARD ISSUANCE')) {
    return 'DEBIT CARD ISSUANCE';
  }
  if (upper.includes('AC XFR FROM GL')) {
    return 'AC XFR FROM GL';
  }

  // Slash-delimited format (common for UPI/, NEFT/, IMPS/, BBPS/)
  if (raw.includes('/')) {
    const parts = raw
      .split('/')
      .map((p) => p.trim())
      .filter(Boolean);

    const candidates = parts.filter((part) => {
      const cleaned = part.toUpperCase().replace(/[^A-Z0-9\s.&'-]/g, '').trim();
      if (!cleaned || cleaned.length < 3) return false;
      if (GENERIC_TOKENS.has(cleaned)) return false;
      // Ignore pure numbers / long ref codes / UPI handles
      if (/^\d+$/.test(cleaned)) return false;
      if (part.includes('@')) return false;
      if (/^[A-Z]{2,5}\d{6,}$/i.test(cleaned)) return false;
      if (/^\d{2,}X+\d*$/i.test(cleaned)) return false;
      // Ignore segments that are mostly digits
      const digits = (part.match(/\d/g) || []).length;
      if (digits > part.length * 0.5 && digits >= 4) return false;
      return true;
    });

    if (candidates.length > 0) {
      // Usually the merchant name is the first non-generic candidate (e.g. UPI/<MERCHANT>/...)
      return candidates[0].replace(/\s+/g, ' ').slice(0, 40).toUpperCase();
    }
  }

  // Dash-delimited format (e.g. UPI-ZOMATO-123456-pay)
  if (raw.includes('-') && /^(UPI|IMPS|NEFT|POS|BIL|ACH)-/i.test(raw)) {
    const parts = raw
      .split('-')
      .map((p) => p.trim())
      .filter(Boolean);
    const candidate = parts.find((p) => {
      const u = p.toUpperCase();
      if (GENERIC_TOKENS.has(u)) return false;
      if (/^\d+$/.test(p) || p.includes('@') || p.length < 3) return false;
      const digits = (p.match(/\d/g) || []).length;
      return digits <= p.length * 0.5;
    });
    if (candidate) {
      return candidate.replace(/\s+/g, ' ').slice(0, 40).toUpperCase();
    }
  }

  // POS / CARD descriptions: strip leading card masks and "POS"
  const posCleaned = raw
    .replace(/^(POS|ECOM|PUR|MB|IB)\s+/i, '')
    .replace(/\b\d{4}[X*]{2,8}\d{4}\b/gi, '')
    .replace(/\b\d{8,}\b/g, '')
    .replace(/\b\d{2}[-/]\d{2}[-/]\d{2,4}\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (posCleaned.length >= 3) {
    // Take first 2-3 meaningful words
    const words = posCleaned.split(' ').filter((w) => {
      const u = w.toUpperCase();
      return !GENERIC_TOKENS.has(u) && !/^\d+$/.test(w);
    });
    if (words.length > 0) {
      return words.slice(0, 3).join(' ').slice(0, 40).toUpperCase();
    }
  }

  return raw.slice(0, 30).toUpperCase();
}

/**
 * Re-run rules across all transactions and return updated array + count of changes.
 * By default, respects rows with `manualCategory: true` unless `includeManualOverrides` is true.
 */
export function applyRulesToTransactions(
  transactions: Transaction[],
  rules: CategoryRule[],
  validCategoryNames: Set<string>,
  options?: { includeManualOverrides?: boolean }
): { updated: Transaction[]; changedCount: number } {
  let changedCount = 0;
  const includeManual = options?.includeManualOverrides ?? false;

  const updated = transactions.map((tx) => {
    if (tx.manualCategory && !includeManual) {
      return tx;
    }
    const matched = matchCategoryWithRule(
      tx.description,
      tx.merchant,
      rules,
      validCategoryNames
    );
    const newCat = matched.category;
    // Keep manually assigned category if no rule matches on a manual entry (unless forced and matched)
    if (tx.source === 'manual' && newCat === UNCATEGORIZED_CATEGORY && !includeManual) {
      return tx;
    }
    if (newCat !== tx.category || (includeManual && tx.manualCategory)) {
      if (newCat !== tx.category) {
        changedCount += 1;
      }
      return {
        ...tx,
        category: newCat,
        matchedRuleKeyword: matched.rule?.keyword,
        manualCategory: includeManual ? false : tx.manualCategory,
      };
    }
    return tx;
  });

  return { updated, changedCount };
}
