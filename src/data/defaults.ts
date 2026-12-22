import type { AppSettings, CategoryDef, CategoryRule, InvestmentHolding } from '../types';

export const INCOME_CATEGORY = 'Income / Credits';
export const UNCATEGORIZED_CATEGORY = 'Other / Uncategorized';

export const DEFAULT_EXCLUDED_CATEGORIES = ['Transfers', 'Investments'];

export const TRANSFER_STARTER_KEYWORDS: string[] = [];

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  themePreference: 'system',
  truePersonalSpending: false,
  excludedCategories: DEFAULT_EXCLUDED_CATEGORIES,
  dismissedMatchPairs: [],
};

export const CATEGORY_COLOR_PALETTE = [
  '#10b981', // emerald
  '#06b6d4', // cyan
  '#6d28d9', // violet light
  '#8b5cf6', // violet dark
  '#6366f1', // indigo
  '#d946ef', // fuchsia
  '#ec4899', // pink
  '#f43f5e', // rose
  '#f97316', // orange
  '#f59e0b', // amber
  '#eab308', // yellow
  '#84cc16', // lime
  '#14b8a6', // teal
  '#0ea5e9', // sky
  '#64748b', // slate
  '#78716c', // stone
];

export const DEFAULT_CATEGORIES: CategoryDef[] = [
  { id: 'cat-groceries', name: 'Groceries & Essentials', color: '#10b981' },
  { id: 'cat-food', name: 'Food & Dining', color: '#f97316' },
  { id: 'cat-travel', name: 'Travel', color: '#8b5cf6' },
  { id: 'cat-shopping', name: 'Shopping & Electronics', color: '#6366f1' },
  { id: 'cat-health', name: 'Health & Medical', color: '#ec4899' },
  { id: 'cat-mobile', name: 'Mobile & Recharge', color: '#0ea5e9' },
  { id: 'cat-bills', name: 'Govt & Bills', color: '#f59e0b' },
  { id: 'cat-entertainment', name: 'Entertainment & Movies', color: '#e11d48' },
  { id: 'cat-education', name: 'Education & College', color: '#06b6d4' },
  { id: 'cat-family', name: 'Family & Friends', color: '#a855f7' },
  { id: 'cat-insurance', name: 'Insurance & LIC', color: '#14b8a6' },
  { id: 'cat-investments', name: 'Investments', color: '#059669' },
  { id: 'cat-income', name: INCOME_CATEGORY, color: '#22c55e', isSystem: true },
  { id: 'cat-other', name: UNCATEGORIZED_CATEGORY, color: '#94a3b8', isSystem: true },
];

export const DEFAULT_RULES: CategoryRule[] = [];

export const DEFAULT_INVESTMENTS: InvestmentHolding[] = [
  { id: 'stock-goldbees', name: 'GOLDBEES', kind: 'stock', amount: 1431.54 },
  { id: 'stock-icicibank', name: 'ICICIBANK', kind: 'stock', amount: 1377.25 },
  { id: 'stock-mon100', name: 'MON100', kind: 'stock', amount: 561.61 },
  { id: 'stock-tatsilv', name: 'TATSILV', kind: 'stock', amount: 207.85 },
  {
    id: 'mf-hdfc-balanced-advantage',
    name: 'HDFC Balanced Advantage Fund - Direct Plan',
    kind: 'mutual_fund',
    amount: 999.2,
  },
  {
    id: 'mf-hdfc-nifty-50',
    name: 'HDFC Nifty 50 Index Fund - Direct Plan',
    kind: 'mutual_fund',
    amount: 4000.99,
  },
  {
    id: 'mf-invesco-smallcap',
    name: 'Invesco India Smallcap Fund',
    kind: 'mutual_fund',
    amount: 1999.89,
  },
  {
    id: 'mf-invesco-smallcap-direct',
    name: 'Invesco India Smallcap Fund - Direct Plan',
    kind: 'mutual_fund',
    amount: 1100.01,
  },
  {
    id: 'mf-kotak-midcap',
    name: 'Kotak Mid Cap Fund - Direct Plan',
    kind: 'mutual_fund',
    amount: 3059.77,
  },
  {
    id: 'mf-parag-parikh-flexi',
    name: 'Parag Parikh Flexi Cap Fund - Direct Plan',
    kind: 'mutual_fund',
    amount: 4999.67,
  },
  {
    id: 'mf-hdfc-liquid',
    name: 'HDFC Liquid Fund - Direct Plan',
    kind: 'mutual_fund',
    amount: 1000.0,
  },
  {
    id: 'lic-policy',
    name: 'LIC Policy',
    kind: 'lic',
    amount: 21232.0,
  },
];
