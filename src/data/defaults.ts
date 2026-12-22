import type { AppSettings, CategoryDef, CategoryRule } from '../types';

export const UNCATEGORIZED_CATEGORY = 'Other / Uncategorized';

export const DEFAULT_EXCLUDED_CATEGORIES = ['Transfers', 'Investments'];

export const TRANSFER_STARTER_KEYWORDS: string[] = [
  'AC XFR FROM GL',
  'SELF TRANSFER',
  'OWN ACCOUNT',
  'OWN A/C',
  'CREDIT CARD',
  'CC BILL',
  'BILLDESK CC',
  'CRED CLUB',
  'CRED PAY',
  'MB TRANSFER',
  'IMPS/SELF',
];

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
  '#3b82f6', // blue
  '#6366f1', // indigo
  '#8b5cf6', // violet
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
  '#a855f7', // purple
  '#78716c', // stone
];

export const DEFAULT_CATEGORIES: CategoryDef[] = [
  { id: 'cat-family-friends', name: 'Family & Friends', color: '#8b5cf6' },
  { id: 'cat-transfers', name: 'Transfers', color: '#475569' },
  { id: 'cat-groceries', name: 'Groceries & Essentials', color: '#10b981' },
  { id: 'cat-food', name: 'Food & Dining', color: '#f97316' },
  { id: 'cat-shopping', name: 'Shopping & Electronics', color: '#3b82f6' },
  { id: 'cat-education', name: 'Education & College', color: '#6366f1' },
  { id: 'cat-health', name: 'Health & Medical', color: '#ec4899' },
  { id: 'cat-insurance', name: 'Insurance & LIC', color: '#06b6d4' },
  { id: 'cat-investments', name: 'Investments', color: '#14b8a6' },
  { id: 'cat-jewellery', name: 'Jewellery & Gold', color: '#eab308' },
  { id: 'cat-mobile', name: 'Mobile & Recharge', color: '#0ea5e9' },
  { id: 'cat-travel', name: 'Travel', color: '#a855f7' },
  { id: 'cat-govt', name: 'Govt & Bills', color: '#f59e0b' },
  { id: 'cat-atm', name: 'ATM Cash', color: '#78716c' },
  { id: 'cat-bank', name: 'Bank Fees & Internal', color: '#64748b' },
  { id: 'cat-income', name: 'Income / Credits', color: '#22c55e' },
  { id: 'cat-cashback', name: 'Cashback Earned', color: '#059669' },
  { id: 'cat-entertainment', name: 'Entertainment & Movies', color: '#e11d48' },
  { id: 'cat-personal-care', name: 'Personal Care', color: '#ec4899' },
  {
    id: 'cat-uncategorized',
    name: UNCATEGORIZED_CATEGORY,
    color: '#94a3b8',
    isSystem: true,
  },
];

export const DEFAULT_RULES: CategoryRule[] = [];
