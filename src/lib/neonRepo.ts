import {
  DEFAULT_CATEGORIES,
  DEFAULT_EXCLUDED_CATEGORIES,
  DEFAULT_INVESTMENTS,
  DEFAULT_RULES,
  DEFAULT_SETTINGS,
  UNCATEGORIZED_CATEGORY,
} from '../data/defaults';
import type {
  AppSettings,
  CategoryDef,
  CategoryRule,
  CsvColumnMappingPreset,
  ImportLogEntry,
  InvestmentHolding,
  PaymentMode,
  PendingImportState,
  ThemePreference,
  Transaction,
  TransactionSource,
  TransactionType,
} from '../types';
import {
  computeSnapshotMetrics,
  verifyMigrationMetrics,
  type LocalSnapshot,
  type MigrationVerification,
} from '../utils/neonMigration';
import { getNeonClient } from './neonClient';

interface DbTransactionRow {
  id: string;
  user_id: string;
  date: string;
  transaction_date: string | null;
  month_key: string;
  sl_no: number | null;
  description: string;
  merchant: string;
  ref_no: string;
  amount: number | string;
  type: TransactionType;
  balance: number | string | null;
  balance_type: TransactionType | null;
  category: string;
  source: TransactionSource;
  payment_mode: PaymentMode | null;
  notes: string | null;
  tags: string[] | null;
  manual_category: boolean;
  legacy_id: string | null;
  matched_rule_keyword: string | null;
  created_at: string;
}

interface DbCategoryRow {
  id: string;
  user_id: string;
  name: string;
  color: string;
  is_system: boolean;
  sort_order: number;
}

interface DbRuleRow {
  id: string;
  user_id: string;
  keyword: string;
  category: string;
  match_type: 'contains';
  priority: number;
}

interface DbImportHistoryRow {
  id: string;
  user_id: string;
  file_name: string;
  imported_at: string;
  total_rows: number;
  imported_count: number;
  duplicate_count: number;
  uncategorized_count: number;
}

interface DbExtraPayload {
  investments?: InvestmentHolding[];
  hiddenCategoryIds?: string[];
  excludeFromSpendCategoryIds?: string[];
  includeWealthInSpent?: boolean;
}

interface DbSettingsRow {
  user_id: string;
  theme_preference: ThemePreference;
  true_personal_spending: boolean;
  excluded_categories: string[];
  last_backup_at: string | null;
  dismissed_match_pairs: string[];
  csv_presets: CsvColumnMappingPreset[] | DbExtraPayload;
  local_migrated_at: string | null;
  updated_at: string;
}

interface DbPendingImportRow {
  user_id: string;
  state: PendingImportState;
  updated_at: string;
}

export interface RemoteUserData {
  transactions: Transaction[];
  categories: CategoryDef[];
  rules: CategoryRule[];
  importHistory: ImportLogEntry[];
  settings: AppSettings;
  csvPresets: CsvColumnMappingPreset[];
  investments: InvestmentHolding[];
  pendingImport: PendingImportState | null;
  localMigratedAt: string | null;
  isFirstTimeUser: boolean;
}

function txToDbRow(userId: string, tx: Transaction): DbTransactionRow {
  return {
    id: tx.id,
    user_id: userId,
    date: tx.date,
    transaction_date: tx.transactionDate ?? null,
    month_key: tx.monthKey,
    sl_no: tx.slNo ?? null,
    description: tx.description,
    merchant: tx.merchant,
    ref_no: tx.refNo ?? '',
    amount: Number(tx.amount.toFixed(2)),
    type: tx.type,
    balance: tx.balance !== undefined && Number.isFinite(tx.balance)
      ? Number(tx.balance.toFixed(2))
      : null,
    balance_type: tx.balanceType ?? null,
    category: tx.category,
    source: tx.source,
    payment_mode: tx.paymentMode ?? null,
    notes: tx.notes ?? null,
    tags: Array.isArray(tx.tags) ? tx.tags : [],
    manual_category: Boolean(tx.manualCategory),
    legacy_id: tx.legacyId ?? null,
    matched_rule_keyword: tx.matchedRuleKeyword ?? null,
    created_at: tx.createdAt || new Date().toISOString(),
  };
}

function dbRowToTx(row: DbTransactionRow): Transaction {
  return {
    id: row.id,
    date: row.date,
    transactionDate: row.transaction_date ?? undefined,
    monthKey: row.month_key,
    slNo: row.sl_no ?? undefined,
    description: row.description,
    merchant: row.merchant,
    refNo: row.ref_no ?? '',
    amount: Number(row.amount),
    type: row.type,
    balance: row.balance !== null && row.balance !== undefined ? Number(row.balance) : undefined,
    balanceType: row.balance_type ?? undefined,
    category: row.category,
    source: row.source,
    paymentMode: row.payment_mode ?? undefined,
    notes: row.notes ?? undefined,
    tags: Array.isArray(row.tags) ? row.tags : undefined,
    manualCategory: Boolean(row.manual_category),
    legacyId: row.legacy_id ?? undefined,
    matchedRuleKeyword: row.matched_rule_keyword ?? undefined,
    createdAt: row.created_at,
  };
}

function resolveTheme(pref: ThemePreference): 'light' | 'dark' {
  if (pref === 'dark' || pref === 'light') return pref;
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

function throwIfError(error: { message: string } | null, context: string): void {
  if (error) {
    throw new Error(`${context}: ${error.message}`);
  }
}

export async function loadAllFromNeon(userId: string): Promise<RemoteUserData> {
  const client = getNeonClient();

  const [txRes, catRes, ruleRes, histRes, setRes, pendRes] = await Promise.all([
    client.from('transactions').select('*').order('date', { ascending: false }),
    client.from('categories').select('*').order('sort_order', { ascending: true }),
    client.from('rules').select('*').order('priority', { ascending: true }),
    client.from('import_history').select('*').order('imported_at', { ascending: false }),
    client.from('settings').select('*').eq('user_id', userId).maybeSingle(),
    client.from('pending_imports').select('*').eq('user_id', userId).maybeSingle(),
  ]);

  throwIfError(txRes.error, 'Failed to load transactions');
  throwIfError(catRes.error, 'Failed to load categories');
  throwIfError(ruleRes.error, 'Failed to load rules');
  throwIfError(histRes.error, 'Failed to load import history');
  throwIfError(setRes.error, 'Failed to load settings');
  throwIfError(pendRes.error, 'Failed to load pending import review');

  const transactions = ((txRes.data ?? []) as DbTransactionRow[]).map(dbRowToTx);
  const rawCats = (catRes.data ?? []) as DbCategoryRow[];
  const rawRules = (ruleRes.data ?? []) as DbRuleRow[];
  const rawHist = (histRes.data ?? []) as DbImportHistoryRow[];
  const settingsRow = (setRes.data ?? null) as DbSettingsRow | null;
  const pendingRow = (pendRes.data ?? null) as DbPendingImportRow | null;

  const rawExtra =
    settingsRow?.csv_presets && !Array.isArray(settingsRow.csv_presets)
      ? (settingsRow.csv_presets as DbExtraPayload)
      : null;

  const hiddenSet = new Set(
    Array.isArray(rawExtra?.hiddenCategoryIds) ? rawExtra.hiddenCategoryIds : []
  );
  const exclSpendSet = new Set(
    Array.isArray(rawExtra?.excludeFromSpendCategoryIds)
      ? rawExtra.excludeFromSpendCategoryIds
      : []
  );

  const categories: CategoryDef[] =
    rawCats.length > 0
      ? rawCats.map((c) => ({
          id: c.id,
          name: c.name,
          color: c.color,
          isSystem: c.is_system || c.name === UNCATEGORIZED_CATEGORY,
          hidden: hiddenSet.has(c.id),
          excludeFromSpend: exclSpendSet.has(c.id) || undefined,
        }))
      : DEFAULT_CATEGORIES;

  const investments: InvestmentHolding[] = Array.isArray(rawExtra?.investments)
    ? rawExtra.investments
    : DEFAULT_INVESTMENTS;

  const rules: CategoryRule[] =
    rawRules.length > 0
      ? rawRules.map((r) => ({
          id: r.id,
          keyword: r.keyword,
          category: r.category,
          matchType: r.match_type ?? 'contains',
        }))
      : DEFAULT_RULES;

  const importHistory: ImportLogEntry[] = rawHist.map((h) => ({
    id: h.id,
    fileName: h.file_name,
    importedAt: h.imported_at,
    totalRows: h.total_rows,
    importedCount: h.imported_count,
    duplicateCount: h.duplicate_count,
    uncategorizedCount: h.uncategorized_count,
  }));

  const themePreference: ThemePreference = settingsRow?.theme_preference ?? 'system';
  const settings: AppSettings = {
    theme: resolveTheme(themePreference),
    themePreference,
    truePersonalSpending: settingsRow?.true_personal_spending ?? true,
    excludedCategories: Array.isArray(settingsRow?.excluded_categories)
      ? settingsRow.excluded_categories
      : DEFAULT_EXCLUDED_CATEGORIES,
    lastBackupAt: settingsRow?.last_backup_at ?? undefined,
    dismissedMatchPairs: Array.isArray(settingsRow?.dismissed_match_pairs)
      ? settingsRow.dismissed_match_pairs
      : [],
    includeWealthInSpent: rawExtra?.includeWealthInSpent === true,
  };

  const csvPresets: CsvColumnMappingPreset[] = Array.isArray(settingsRow?.csv_presets)
    ? settingsRow.csv_presets
    : [];

  const isFirstTimeUser = !settingsRow && rawCats.length === 0 && rawRules.length === 0;

  return {
    transactions,
    categories,
    rules,
    importHistory,
    settings,
    csvPresets,
    investments,
    pendingImport: pendingRow?.state ?? null,
    localMigratedAt: settingsRow?.local_migrated_at ?? null,
    isFirstTimeUser,
  };
}

export async function upsertRemoteTransactions(
  userId: string,
  transactions: Transaction[]
): Promise<void> {
  if (transactions.length === 0) return;
  const client = getNeonClient();
  const chunkSize = 200;
  for (let i = 0; i < transactions.length; i += chunkSize) {
    const chunk = transactions.slice(i, i + chunkSize).map((tx) => txToDbRow(userId, tx));
    const { error } = await client
      .from('transactions')
      .upsert(chunk, { onConflict: 'user_id,id' });
    throwIfError(error, 'Failed to save transactions');
  }
}

export async function deleteRemoteTransaction(userId: string, txId: string): Promise<void> {
  const client = getNeonClient();
  const { error } = await client
    .from('transactions')
    .delete()
    .eq('user_id', userId)
    .eq('id', txId);
  throwIfError(error, 'Failed to delete transaction');
}

export async function replaceRemoteCategories(
  userId: string,
  categories: CategoryDef[]
): Promise<void> {
  const client = getNeonClient();
  const del = await client.from('categories').delete().eq('user_id', userId);
  throwIfError(del.error, 'Failed to clear old categories');
  if (categories.length === 0) return;
  const rows: DbCategoryRow[] = categories.map((c, idx) => ({
    id: c.id,
    user_id: userId,
    name: c.name,
    color: c.color,
    is_system: Boolean(c.isSystem),
    sort_order: idx,
  }));
  const { error } = await client.from('categories').insert(rows);
  throwIfError(error, 'Failed to save categories');
}

export async function replaceRemoteRules(
  userId: string,
  rules: CategoryRule[]
): Promise<void> {
  const client = getNeonClient();
  const del = await client.from('rules').delete().eq('user_id', userId);
  throwIfError(del.error, 'Failed to clear old rules');
  if (rules.length === 0) return;
  const rows: DbRuleRow[] = rules.map((r, idx) => ({
    id: r.id,
    user_id: userId,
    keyword: r.keyword,
    category: r.category,
    match_type: r.matchType,
    priority: idx,
  }));
  const { error } = await client.from('rules').insert(rows);
  throwIfError(error, 'Failed to save rules');
}

export async function upsertRemoteImportHistory(
  userId: string,
  entries: ImportLogEntry[]
): Promise<void> {
  if (entries.length === 0) return;
  const client = getNeonClient();
  const rows: DbImportHistoryRow[] = entries.map((h) => ({
    id: h.id,
    user_id: userId,
    file_name: h.fileName,
    imported_at: h.importedAt,
    total_rows: h.totalRows,
    imported_count: h.importedCount,
    duplicate_count: h.duplicateCount,
    uncategorized_count: h.uncategorizedCount,
  }));
  const { error } = await client
    .from('import_history')
    .upsert(rows, { onConflict: 'user_id,id' });
  throwIfError(error, 'Failed to save import history');
}

export async function saveRemoteSettings(
  userId: string,
  settings: AppSettings,
  csvPresetsOrExtra: CsvColumnMappingPreset[] | DbExtraPayload,
  localMigratedAt?: string | null
): Promise<void> {
  const client = getNeonClient();
  const payload: DbSettingsRow = {
    user_id: userId,
    theme_preference: settings.themePreference ?? DEFAULT_SETTINGS.themePreference ?? 'system',
    true_personal_spending: settings.truePersonalSpending,
    excluded_categories: settings.excludedCategories,
    last_backup_at: settings.lastBackupAt ?? null,
    dismissed_match_pairs: settings.dismissedMatchPairs ?? [],
    csv_presets: csvPresetsOrExtra,
    local_migrated_at: localMigratedAt ?? null,
    updated_at: new Date().toISOString(),
  };
  const { error } = await client.from('settings').upsert(payload, { onConflict: 'user_id' });
  throwIfError(error, 'Failed to save settings');
}

export async function saveRemotePendingImport(
  userId: string,
  state: PendingImportState | null
): Promise<void> {
  const client = getNeonClient();
  if (!state) {
    const { error } = await client
      .from('pending_imports')
      .delete()
      .eq('user_id', userId);
    throwIfError(error, 'Failed to clear pending import review');
    return;
  }
  const { error } = await client
    .from('pending_imports')
    .upsert(
      { user_id: userId, state, updated_at: new Date().toISOString() },
      { onConflict: 'user_id' }
    );
  throwIfError(error, 'Failed to save pending import review');
}

export async function clearAllRemoteData(userId: string): Promise<void> {
  const client = getNeonClient();
  await Promise.all([
    client.from('transactions').delete().eq('user_id', userId),
    client.from('import_history').delete().eq('user_id', userId),
    client.from('pending_imports').delete().eq('user_id', userId),
  ]);
  await replaceRemoteCategories(userId, DEFAULT_CATEGORIES);
  await replaceRemoteRules(userId, DEFAULT_RULES);
  await saveRemoteSettings(userId, DEFAULT_SETTINGS, [], null);
}

/**
 * Seeds default categories, rules, and settings for a brand-new Neon user account.
 */
export async function seedDefaultsForNewUser(userId: string): Promise<void> {
  await replaceRemoteCategories(userId, DEFAULT_CATEGORIES);
  await replaceRemoteRules(userId, DEFAULT_RULES);
  await saveRemoteSettings(userId, DEFAULT_SETTINGS, [], null);
}

/**
 * Migrates a localStorage snapshot into Neon idempotently, then reads Neon back
 * and verifies counts and rupee totals before returning verification results.
 */
export async function migrateLocalSnapshotToNeon(
  userId: string,
  snapshot: LocalSnapshot
): Promise<MigrationVerification> {
  const localMetrics = computeSnapshotMetrics(snapshot);

  await upsertRemoteTransactions(userId, snapshot.transactions);
  await replaceRemoteCategories(userId, snapshot.categories);
  await replaceRemoteRules(userId, snapshot.rules);
  await upsertRemoteImportHistory(userId, snapshot.importHistory);
  if (snapshot.pendingImport) {
    await saveRemotePendingImport(userId, snapshot.pendingImport);
  }
  await saveRemoteSettings(
    userId,
    snapshot.settings,
    snapshot.csvPresets,
    new Date().toISOString()
  );

  // Read back from Neon and verify every count & total
  const verifiedRemote = await loadAllFromNeon(userId);
  const remoteMetrics = computeSnapshotMetrics(verifiedRemote);
  return verifyMigrationMetrics(localMetrics, remoteMetrics);
}
