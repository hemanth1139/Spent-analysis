import type {
  AppSettings,
  CategoryDef,
  InvestmentHolding,
  TransactionType,
} from '../types';

export const INCOME_CATEGORY = 'Income / Credits';
export const UNCATEGORIZED_CATEGORY = 'Other / Uncategorized';
export const CASHBACK_CATEGORY = 'Cashback Earned';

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

const EXP = (id: string, name: string, color: string): CategoryDef => ({
  id,
  name,
  color,
  direction: 'DR',
});
const INC = (id: string, name: string, color: string): CategoryDef => ({
  id,
  name,
  color,
  direction: 'CR',
});

export const DEFAULT_CATEGORIES: CategoryDef[] = [
  // Expense categories
  EXP('cat-exp-food', 'Food & Dining', '#d4af37'),
  EXP('cat-exp-groceries', 'Groceries', '#b8860b'),
  EXP('cat-exp-travel', 'Transportation & Travel', '#8a6d1f'),
  EXP('cat-exp-education', 'Education & College', '#7a6a4f'),
  EXP('cat-exp-entertainment', 'Entertainment & Subscriptions', '#5c5346'),
  EXP('cat-exp-mobile', 'Mobile & Internet', '#c9a86a'),
  EXP('cat-exp-pharmacy', 'Pharmacy & Healthcare', '#a08050'),
  EXP('cat-exp-shopping', 'Online Shopping', '#6e5a2e'),
  EXP('cat-exp-investments', 'Investments', '#4f6b46'),
  EXP('cat-exp-family', 'Family & Friends', '#e7c86a'),
  EXP('cat-exp-charges', 'Service & Account Charges', '#b59a5f'),
  EXP('cat-exp-insurance', 'LIC', '#6b5d3f'),
  EXP('cat-exp-misc', 'Miscellaneous', '#3f3a30'),
  // Income categories
  INC('cat-inc-cashback', CASHBACK_CATEGORY, '#3e7c4f'),
  INC('cat-inc-pocket', 'Pocket Money', '#4a7c59'),
  INC('cat-inc-scholarship', 'Scholarship', '#35705a'),
  INC('cat-inc-freelance', 'Freelancing', '#2f5d4a'),
  INC('cat-inc-gifts', 'Gifts Received', '#6b8f71'),
  INC('cat-inc-other', 'Other Income', '#5c6b58'),
];

const INCOME_CATEGORY_NAMES = new Set([
  CASHBACK_CATEGORY,
  'Pocket Money',
  'Scholarship',
  'Freelancing',
  'Gifts Received',
  'Other Income',
  INCOME_CATEGORY,
]);

/** Category ids from the previous default set — dropped during structure migration. */
const LEGACY_DEFAULT_IDS = new Set([
  'cat-groceries',
  'cat-food',
  'cat-travel',
  'cat-shopping',
  'cat-health',
  'cat-mobile',
  'cat-bills',
  'cat-entertainment',
  'cat-education',
  'cat-family',
  'cat-insurance',
  'cat-investments',
  'cat-income',
  'cat-uncategorized',
  'cat-other',
  'cat-exp-personal-care',
  'cat-exp-bills',
]);

const REMOVED_CATEGORY_NAMES = new Set([
  'other / uncategorized',
  'atm / cash withdrawal',
  'atm cash withdrawal',
  'atm / cash',
  'atm cash',
  'other bills',
  'personal care',
  'transfers',
]);

/** DR for expenses, CR for income categories (explicit direction wins, else name match). */
export function getCategoryDirection(cat: CategoryDef): TransactionType {
  if (cat.direction) return cat.direction;
  return INCOME_CATEGORY_NAMES.has(cat.name) ? 'CR' : 'DR';
}

export function isIncomeCategory(cat: CategoryDef): boolean {
  return getCategoryDirection(cat) === 'CR';
}

/**
 * Migrates stored categories to the current default structure: defaults are
 * merged with any previously saved color/hidden/exclude flags (matched by id
 * or name), legacy default categories are dropped, and user-created custom
 * categories are preserved.
 */
export function ensureCategoryStructure(stored: CategoryDef[]): CategoryDef[] {
  if (stored.length === 0) return DEFAULT_CATEGORIES;

  const byId = new Map(stored.map((c) => [c.id, c]));
  const byName = new Map(stored.map((c) => [c.name.toLowerCase(), c]));
  const matchedStoredIds = new Set<string>();

  const merged = DEFAULT_CATEGORIES.map((def) => {
    const prev = byId.get(def.id) ?? byName.get(def.name.toLowerCase());
    if (!prev) return def;
    matchedStoredIds.add(prev.id);
    return {
      ...def,
      color: prev.color || def.color,
      hidden: prev.hidden,
      excludeFromSpend: prev.excludeFromSpend,
    };
  });

  const extras = stored.filter(
    (c) =>
      !matchedStoredIds.has(c.id) &&
      !LEGACY_DEFAULT_IDS.has(c.id) &&
      !REMOVED_CATEGORY_NAMES.has(c.name.trim().toLowerCase()) &&
      c.name.trim().toLowerCase() !== 'insurance'
  );

  return [...merged, ...extras];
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
];
