export type TransactionType = 'DR' | 'CR';

export type TransactionSource = 'kotak_csv' | 'manual';

export type PaymentMode = 'Cash' | 'Other Bank' | 'UPI' | 'Card';

export interface Transaction {
  id: string;
  date: string; // ISO YYYY-MM-DD (Value Date for CSV)
  transactionDate?: string; // Raw Transaction Date string from CSV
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
  manualCategory?: boolean; // True if user explicitly overrode category on this row
  legacyId?: string; // Pre-v2 deterministic Kotak ID preserved during migration
  matchedRuleKeyword?: string; // Optional audit trail of the rule keyword that matched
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
  isSystem?: boolean; // Protect 'Other / Uncategorized' from deletion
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
  lastBackupAt?: string; // ISO timestamp
  dismissedMatchPairs?: string[]; // Array of "${manualId}::${importedId}" keys
}

export interface PendingImportItem {
  transaction: Transaction;
  matchedRuleId: string | null;
  matchedRuleKeyword: string | null;
  suggestedCategory: string;
  accepted: boolean; // true for user-accepted categorised rows; uncategorised rows are auto-saved as Other without blocking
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
  headerRowIndex: number; // 0-based or -1 for auto
  dateColumn: number;
  descriptionColumn: number;
  refColumn: number; // -1 if none
  amountColumn: number; // -1 if separate debit/credit columns
  typeColumn: number; // -1 if separate debit/credit columns or signed amount
  debitColumn: number; // -1 if single amount column
  creditColumn: number; // -1 if single amount column
  balanceColumn: number; // -1 if none
  dateFormat: 'DMY' | 'MDY' | 'YMD';
}

export interface AppBackupData {
  version: number;
  exportedAt: string;
  transactions: Transaction[];
  rules: CategoryRule[];
  categories: CategoryDef[];
  importHistory: ImportLogEntry[];
  settings?: Partial<AppSettings>;
}

export type PageId = 'home' | 'transactions' | 'investments' | 'settings';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning' | 'error';
}

export interface TransactionFilters {
  search: string;
  month: string; // 'ALL' or YYYY-MM
  category: string; // 'ALL' or category name
  type: 'ALL' | TransactionType;
  source: 'ALL' | TransactionSource;
  uncategorizedOnly: boolean;
}
