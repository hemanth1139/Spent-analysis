export type TransactionType = 'DR' | 'CR';

export interface Transaction {
  id: string;
  date: string; // ISO YYYY-MM-DD
  monthKey: string; // YYYY-MM
  amount: number; // Always positive number
  type: TransactionType;
  category: string; // Category name
  createdAt: string;
  /** Free-text note for ledger entries (where money came from / went). */
  description?: string;
  /** 'ledger' = individual transaction; monthly totals have no entryKind. */
  entryKind?: 'ledger';
}

export interface CategoryDef {
  id: string;
  name: string;
  color: string;
  isSystem?: boolean;
  hidden?: boolean;
  /** DR = expense, CR = income. Inferred from name when absent. */
  direction?: TransactionType;
  /** When true, DR entries in this category are excluded from "true" spending totals (e.g. cashback/refunds). */
  excludeFromSpend?: boolean;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface AppSettings {
  theme: 'light' | 'dark';
  themePreference?: ThemePreference;
  lastBackupAt?: string;
  /** When true, Investments & Insurance/LIC categories count toward "Spent" on the dashboard. Default off. */
  includeWealthInSpent?: boolean;
}

export type InvestmentKind = 'stock' | 'mutual_fund' | 'lic';

export interface InvestmentContribution {
  id: string;
  /** ISO YYYY-MM-DD */
  date: string;
  amount: number;
}

export interface InvestmentHolding {
  id: string;
  name: string;
  kind: InvestmentKind;
  amount: number;
  createdAt?: string;
  /** Optional date the holding was first bought (ISO YYYY-MM-DD). */
  date?: string;
  /** Dated top-up contributions; `amount` always equals base + sum(contributions). */
  contributions?: InvestmentContribution[];
}

export interface AppBackupData {
  version: number;
  exportedAt: string;
  transactions: Transaction[];
  categories: CategoryDef[];
  investments?: InvestmentHolding[];
  settings?: Partial<AppSettings>;
}

export type PageId =
  | 'home'
  | 'monthly'
  | 'transactions'
  | 'investments'
  | 'settings';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}
