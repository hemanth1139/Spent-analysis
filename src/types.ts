export type TransactionType = 'DR' | 'CR';

export type TransactionSource = 'kotak_csv' | 'manual';

export type PaymentMode = 'Cash' | 'Other Bank' | 'UPI' | 'Card';

export interface Transaction {
  id: string;
  date: string; // ISO YYYY-MM-DD
  transactionDate?: string;
  monthKey: string; // YYYY-MM
  slNo?: number;
  description: string;
  merchant: string;
  refNo: string;
  amount: number; // Always positive number
  type: TransactionType;
  balance?: number;
  balanceType?: TransactionType;
  category: string; // Category name
  source: TransactionSource;
  paymentMode?: PaymentMode;
  notes?: string;
  tags?: string[];
  manualCategory?: boolean;
  legacyId?: string;
  matchedRuleKeyword?: string;
  createdAt: string;
}

export interface CategoryRule {
  id: string;
  keyword: string;
  category: string;
  matchType: 'contains';
}

export interface CategoryDef {
  id: string;
  name: string;
  color: string;
  isSystem?: boolean;
  hidden?: boolean;
  /** When true, DR entries in this category are excluded from "true" spending totals (e.g. cashback/refunds). */
  excludeFromSpend?: boolean;
}

export interface ImportLogEntry {
  id: string;
  fileName: string;
  importedAt: string;
  totalRows: number;
  importedCount: number;
  duplicateCount: number;
  uncategorizedCount: number;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface AppSettings {
  theme: 'light' | 'dark';
  themePreference?: ThemePreference;
  truePersonalSpending: boolean;
  excludedCategories: string[];
  lastBackupAt?: string;
  dismissedMatchPairs?: string[];
  /** When true, Investments & Insurance/LIC categories count toward "Spent" on the dashboard. Default off. */
  includeWealthInSpent?: boolean;
}

export interface PendingImportItem {
  transaction: Transaction;
  matchedRuleId: string | null;
  matchedRuleKeyword: string | null;
  suggestedCategory: string;
  accepted: boolean;
  isUncategorized: boolean;
}

export interface PendingImportState {
  id: string;
  fileName: string;
  sourceBank: string;
  createdAt: string;
  totalValidRows: number;
  duplicateCount: number;
  items: PendingImportItem[];
}

export interface CsvColumnMappingPreset {
  id: string;
  name: string;
  headerRowIndex: number;
  dateColumn: number;
  descriptionColumn: number;
  refColumn: number;
  amountColumn: number;
  typeColumn: number;
  debitColumn: number;
  creditColumn: number;
  balanceColumn: number;
  dateFormat: 'DMY' | 'MDY' | 'YMD';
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

export type PageId = 'home' | 'monthly' | 'investments' | 'settings';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}
