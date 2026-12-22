import type { Transaction } from '../types';

export type InvestmentKind = 'stock' | 'mutual_fund' | 'lic';
export type MutualFundMode = 'SIP' | 'Lump Sum';
export type LicFrequency = 'Monthly' | 'Quarterly' | 'Half-Yearly' | 'Yearly';

export interface InvestmentHolding {
  id: string;
  name: string;
  kind: InvestmentKind;
  initialInvested: number;
  isCustom?: boolean;

  // Stock fields
  quantity?: number;
  avgBuyPrice?: number;
  currentPrice?: number;

  // Mutual fund fields
  investmentMode?: MutualFundMode;
  units?: number;
  currentValue?: number;
  nextSipDate?: string; // YYYY-MM-DD

  // LIC fields
  policyNumber?: string;
  premium?: number;
  frequency?: LicFrequency;
  nextDueDate?: string; // YYYY-MM-DD
  sumAssured?: number;
  maturityDate?: string; // YYYY-MM-DD
}

export type HoldingOverridesMap = Record<string, Partial<InvestmentHolding>>;

export const INVESTMENT_TAG_PREFIX = 'inv:';
export const INVESTMENT_BASELINE_TAG = 'inv:__baseline__';

export const DEFAULT_INVESTMENT_HOLDINGS: InvestmentHolding[] = [
  // Stocks & ETFs (Baseline total: ₹3,578.25)
  {
    id: 'stock-goldbees',
    name: 'GOLDBEES',
    kind: 'stock',
    initialInvested: 1431.54,
    quantity: 1,
    avgBuyPrice: 1431.54,
    currentPrice: 1431.54,
  },
  {
    id: 'stock-icicibank',
    name: 'ICICIBANK',
    kind: 'stock',
    initialInvested: 1377.25,
    quantity: 1,
    avgBuyPrice: 1377.25,
    currentPrice: 1377.25,
  },
  {
    id: 'stock-mon100',
    name: 'MON100',
    kind: 'stock',
    initialInvested: 561.61,
    quantity: 1,
    avgBuyPrice: 561.61,
    currentPrice: 561.61,
  },
  {
    id: 'stock-tatsilv',
    name: 'TATSILV',
    kind: 'stock',
    initialInvested: 207.85,
    quantity: 1,
    avgBuyPrice: 207.85,
    currentPrice: 207.85,
  },

  // Mutual Funds (Baseline total: ₹17,159.53)
  {
    id: 'mf-hdfc-balanced-advantage',
    name: 'HDFC Balanced Advantage Fund - Direct Plan',
    kind: 'mutual_fund',
    initialInvested: 999.2,
    investmentMode: 'Lump Sum',
    currentValue: 999.2,
  },
  {
    id: 'mf-hdfc-nifty-50',
    name: 'HDFC Nifty 50 Index Fund - Direct Plan',
    kind: 'mutual_fund',
    initialInvested: 4000.99,
    investmentMode: 'Lump Sum',
    currentValue: 4000.99,
  },
  {
    id: 'mf-invesco-smallcap',
    name: 'Invesco India Smallcap Fund',
    kind: 'mutual_fund',
    initialInvested: 1999.89,
    investmentMode: 'Lump Sum',
    currentValue: 1999.89,
  },
  {
    id: 'mf-invesco-smallcap-direct',
    name: 'Invesco India Smallcap Fund - Direct Plan',
    kind: 'mutual_fund',
    initialInvested: 1100.01,
    investmentMode: 'SIP',
    currentValue: 1100.01,
  },
  {
    id: 'mf-kotak-midcap',
    name: 'Kotak Mid Cap Fund - Direct Plan',
    kind: 'mutual_fund',
    initialInvested: 3059.77,
    investmentMode: 'Lump Sum',
    currentValue: 3059.77,
  },
  {
    id: 'mf-parag-parikh-flexi',
    name: 'Parag Parikh Flexi Cap Fund - Direct Plan',
    kind: 'mutual_fund',
    initialInvested: 4999.67,
    investmentMode: 'Lump Sum',
    currentValue: 4999.67,
  },
  {
    id: 'mf-hdfc-liquid',
    name: 'HDFC Liquid Fund - Direct Plan',
    kind: 'mutual_fund',
    initialInvested: 1000.0,
    investmentMode: 'Lump Sum',
    currentValue: 1000.0,
  },

  // LIC (Separate from Stocks & Mutual Funds, Baseline: ₹21,232.00)
  {
    id: 'lic-policy',
    name: 'LIC Policy',
    kind: 'lic',
    initialInvested: 21232.0,
    premium: 1514,
    frequency: 'Monthly',
  },
];

const CUSTOM_INVESTMENTS_KEY = 'kotak-ledger-custom-investments';
const PORTFOLIO_OVERRIDES_KEY = 'kotak-ledger-portfolio-overrides-v1';
const PORTFOLIO_UPDATED_AT_KEY = 'kotak-ledger-portfolio-updated-at';

export function loadCustomInvestmentHoldings(): InvestmentHolding[] {
  try {
    if (typeof localStorage === 'undefined') return [];
    const raw = localStorage.getItem(CUSTOM_INVESTMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as InvestmentHolding[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomInvestmentHoldings(holdings: InvestmentHolding[]): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const customOnly = holdings.filter((h) => h.isCustom);
    localStorage.setItem(CUSTOM_INVESTMENTS_KEY, JSON.stringify(customOnly));
  } catch {
    // ignore storage errors
  }
}

export function loadHoldingOverrides(): HoldingOverridesMap {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(PORTFOLIO_OVERRIDES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as HoldingOverridesMap) : {};
  } catch {
    return {};
  }
}

export function saveHoldingOverrides(overrides: HoldingOverridesMap): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(PORTFOLIO_OVERRIDES_KEY, JSON.stringify(overrides));
  } catch {
    // ignore storage errors
  }
}

export function loadPortfolioUpdatedAt(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(PORTFOLIO_UPDATED_AT_KEY);
  } catch {
    return null;
  }
}

export function savePortfolioUpdatedAt(isoTimestamp: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(PORTFOLIO_UPDATED_AT_KEY, isoTimestamp);
  } catch {
    // ignore storage errors
  }
}

export function getTransactionHoldingId(tx: Transaction): string | null {
  if (!Array.isArray(tx.tags)) return null;
  const tag = tx.tags.find((t) => t.startsWith(INVESTMENT_TAG_PREFIX));
  if (!tag) return null;
  return tag.slice(INVESTMENT_TAG_PREFIX.length) || null;
}

export function isInvestmentTransaction(tx: Transaction): boolean {
  return (
    tx.type === 'DR' &&
    (tx.category === 'Investments' || tx.category === 'Insurance & LIC')
  );
}

export function isUnassignedInvestmentTransaction(tx: Transaction): boolean {
  return isInvestmentTransaction(tx) && getTransactionHoldingId(tx) === null;
}

export function withTransactionHoldingTag(
  tags: string[] | undefined,
  holdingId: string | null
): string[] {
  const cleaned = (tags ?? []).filter((t) => !t.startsWith(INVESTMENT_TAG_PREFIX));
  if (!holdingId) return cleaned;
  return [...cleaned, `${INVESTMENT_TAG_PREFIX}${holdingId}`];
}
