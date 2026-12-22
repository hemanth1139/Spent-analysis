import type { AppSettings, CategoryDef, InvestmentHolding } from '../types';

export const INCOME_CATEGORY = 'Income / Credits';
export const UNCATEGORIZED_CATEGORY = 'Other / Uncategorized';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  themePreference: 'system',
};

export const CATEGORY_COLOR_PALETTE = [
  '#d4af37', // gold
  '#b8860b', // bronze
  '#8a6d1f', // antique gold
  '#6e5a2e', // olive bronze
  '#a08050', // copper
  '#7a6a4f', // taupe
  '#c9a86a', // light gold
  '#5c5346', // warm charcoal
  '#e7c86a', // champagne
  '#96700f', // deep gold
  '#4a4438', // graphite
  '#8f8574', // stone
  '#d9c48f', // pale gold
  '#6b5d3f', // moss
  '#b59a5f', // sand
  '#3f3a30', // onyx
];

export const DEFAULT_CATEGORIES: CategoryDef[] = [
  { id: 'cat-groceries', name: 'Groceries & Essentials', color: '#b8860b' },
  { id: 'cat-food', name: 'Food & Dining', color: '#d4af37' },
  { id: 'cat-travel', name: 'Travel', color: '#8a6d1f' },
  { id: 'cat-shopping', name: 'Shopping & Electronics', color: '#6e5a2e' },
  { id: 'cat-health', name: 'Health & Medical', color: '#a08050' },
  { id: 'cat-mobile', name: 'Mobile & Recharge', color: '#c9a86a' },
  { id: 'cat-bills', name: 'Govt & Bills', color: '#96700f' },
  { id: 'cat-entertainment', name: 'Entertainment & Movies', color: '#5c5346' },
  { id: 'cat-education', name: 'Education & College', color: '#7a6a4f' },
  { id: 'cat-family', name: 'Family & Friends', color: '#e7c86a' },
  { id: 'cat-insurance', name: 'Insurance & LIC', color: '#6b7a3f' },
  { id: 'cat-investments', name: 'Investments', color: '#4f6b46' },
  { id: 'cat-income', name: INCOME_CATEGORY, color: '#3e7c4f', isSystem: true },
  { id: 'cat-other', name: UNCATEGORIZED_CATEGORY, color: '#8f8574', isSystem: true },
];

/** Previous default colors per category id — used to migrate untouched defaults to the gold palette. */
const LEGACY_CATEGORY_COLORS: Record<string, string> = {
  'cat-groceries': '#10b981',
  'cat-food': '#f97316',
  'cat-travel': '#8b5cf6',
  'cat-shopping': '#6366f1',
  'cat-health': '#ec4899',
  'cat-mobile': '#0ea5e9',
  'cat-bills': '#f59e0b',
  'cat-entertainment': '#e11d48',
  'cat-education': '#06b6d4',
  'cat-family': '#a855f7',
  'cat-insurance': '#14b8a6',
  'cat-investments': '#059669',
  'cat-income': '#22c55e',
  'cat-other': '#94a3b8',
};

const NEW_COLOR_BY_ID = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c.color]));

/**
 * Recolors categories that still carry an old default color to the new gold
 * palette. Custom/user-picked colors are preserved.
 */
export function migrateCategoryColors(categories: CategoryDef[]): {
  categories: CategoryDef[];
  changed: boolean;
} {
  let changed = false;
  const next = categories.map((c) => {
    const legacy = LEGACY_CATEGORY_COLORS[c.id];
    const nextColor = NEW_COLOR_BY_ID.get(c.id);
    if (legacy && nextColor && c.color.toLowerCase() === legacy.toLowerCase()) {
      changed = true;
      return { ...c, color: nextColor };
    }
    return c;
  });
  return { categories: next, changed };
}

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
