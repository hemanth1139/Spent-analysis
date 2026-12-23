import {
  DEFAULT_CATEGORIES,
  DEFAULT_INVESTMENTS,
  DEFAULT_SETTINGS,
  UNCATEGORIZED_CATEGORY,
  ensureCategoryStructure,
} from '../data/defaults';
import type {
  AppSettings,
  CategoryDef,
  InvestmentHolding,
  ThemePreference,
  Transaction,
  TransactionType,
} from '../types';
import { computeSnapshotMetrics, verifyMigrationMetrics, type LocalSnapshot, type MigrationVerification } from '../utils/neonMigration';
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
  source: string;
  payment_mode: string | null;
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

/** Extra app data stored inside the settings row's JSONB column. */
export interface DbExtraPayload {
  investments?: InvestmentHolding[];
  hiddenCategoryIds?: string[];
  excludeFromSpendCategoryIds?: string[];
  includeWealthInSpent?: boolean;
  categoryDirections?: Record<string, TransactionType>;
  /** One-time flag: old monthly totals were wiped when ledger mode shipped. */
  ledgerWipeV1?: boolean;
  /** Category IDs marked as fixed bills for "Copy fixed bills". */
  fixedBillCategoryIds?: string[];
}

interface DbSettingsRow {
  user_id: string;
  theme_preference: ThemePreference;
  last_backup_at: string | null;
  local_migrated_at: string | null;
  updated_at: string;
  /** JSONB column; holds the DbExtraPayload object (name is legacy). */
  csv_presets: unknown;
}

export interface RemoteUserData {
  transactions: Transaction[];
  categories: CategoryDef[];
  settings: AppSettings;
  investments: InvestmentHolding[];
  localMigratedAt: string | null;
  isFirstTimeUser: boolean;
  ledgerWipeV1: boolean;
}

function txToDbRow(userId: string, tx: Transaction): DbTransactionRow {
  return {
    id: tx.id,
    user_id: userId,
    date: tx.date,
    transaction_date: null,
    month_key: tx.monthKey,
    sl_no: null,
    description:
      tx.entryKind === 'ledger'
        ? tx.description?.trim() || 'Manual entry'
        : 'Monthly entry',
    merchant: tx.description?.trim() || tx.category,
    ref_no: '',
    amount: Number(tx.amount.toFixed(2)),
    type: tx.type,
    balance: null,
    balance_type: null,
    category: tx.category,
    source: tx.entryKind === 'ledger' ? 'ledger' : 'monthly',
    payment_mode: null,
    notes: null,
    tags: [],
    manual_category: true,
    legacy_id: null,
    matched_rule_keyword: null,
    created_at: tx.createdAt || new Date().toISOString(),
  };
}

function dbRowToTx(row: DbTransactionRow): Transaction {
  const isLedger = row.source === 'ledger';
  return {
    id: row.id,
    date: row.date,
    monthKey: row.month_key,
    amount: Number(row.amount),
    type: row.type,
    category: row.category,
    createdAt: row.created_at,
    description: isLedger ? row.description || undefined : undefined,
    entryKind: isLedger ? 'ledger' : undefined,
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

  const [txRes, catRes, setRes] = await Promise.all([
    client.from('transactions').select('*').order('date', { ascending: false }),
    client.from('categories').select('*').order('sort_order', { ascending: true }),
    client.from('settings').select('*').eq('user_id', userId).maybeSingle(),
  ]);

  throwIfError(txRes.error, 'Failed to load transactions');
  throwIfError(catRes.error, 'Failed to load categories');
  throwIfError(setRes.error, 'Failed to load settings');

  const transactions = ((txRes.data ?? []) as DbTransactionRow[]).map(dbRowToTx);
  const rawCats = (catRes.data ?? []) as DbCategoryRow[];
  const settingsRow = (setRes.data ?? null) as DbSettingsRow | null;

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

  const directionMap =
    rawExtra?.categoryDirections && typeof rawExtra.categoryDirections === 'object'
      ? rawExtra.categoryDirections
      : {};

  const categories = ensureCategoryStructure(
    rawCats.length > 0
      ? rawCats.map((c) => ({
          id: c.id,
          name: c.name,
          color: c.color,
          isSystem: c.is_system || c.name === UNCATEGORIZED_CATEGORY,
          hidden: hiddenSet.has(c.id),
          excludeFromSpend: exclSpendSet.has(c.id) || undefined,
          direction: directionMap[c.id],
        }))
      : DEFAULT_CATEGORIES
  );

  const investments: InvestmentHolding[] = Array.isArray(rawExtra?.investments)
    ? rawExtra.investments
    : DEFAULT_INVESTMENTS;

  const themePreference: ThemePreference = settingsRow?.theme_preference ?? 'system';
  const settings: AppSettings = {
    theme: resolveTheme(themePreference),
    themePreference,
    lastBackupAt: settingsRow?.last_backup_at ?? undefined,
    includeWealthInSpent: rawExtra?.includeWealthInSpent === true,
    fixedBillCategoryIds: Array.isArray(rawExtra?.fixedBillCategoryIds)
      ? rawExtra.fixedBillCategoryIds
      : undefined,
  };

  const isFirstTimeUser = !settingsRow && rawCats.length === 0;

  return {
    transactions,
    categories,
    settings,
    investments,
    localMigratedAt: settingsRow?.local_migrated_at ?? null,
    isFirstTimeUser,
    ledgerWipeV1: rawExtra?.ledgerWipeV1 === true,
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

export async function deleteAllRemoteTransactions(userId: string): Promise<void> {
  const client = getNeonClient();
  const { error } = await client
    .from('transactions')
    .delete()
    .eq('user_id', userId);
  throwIfError(error, 'Failed to clear transactions');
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

export async function saveRemoteSettings(
  userId: string,
  settings: AppSettings,
  extra: DbExtraPayload,
  localMigratedAt?: string | null
): Promise<void> {
  const client = getNeonClient();
  const payload = {
    user_id: userId,
    theme_preference: settings.themePreference ?? DEFAULT_SETTINGS.themePreference ?? 'system',
    last_backup_at: settings.lastBackupAt ?? null,
    csv_presets: extra,
    local_migrated_at: localMigratedAt ?? null,
    updated_at: new Date().toISOString(),
  };
  const { error } = await client.from('settings').upsert(payload, { onConflict: 'user_id' });
  throwIfError(error, 'Failed to save settings');
}

export async function clearAllRemoteData(userId: string): Promise<void> {
  const client = getNeonClient();
  await Promise.all([
    client.from('transactions').delete().eq('user_id', userId),
    client.from('import_history').delete().eq('user_id', userId),
    client.from('pending_imports').delete().eq('user_id', userId),
  ]);
  await replaceRemoteCategories(userId, DEFAULT_CATEGORIES);
  await saveRemoteSettings(userId, DEFAULT_SETTINGS, { investments: DEFAULT_INVESTMENTS }, null);
}

/**
 * Seeds default categories, investments, and settings for a brand-new Neon user account.
 */
export async function seedDefaultsForNewUser(userId: string): Promise<void> {
  await replaceRemoteCategories(userId, DEFAULT_CATEGORIES);
  await saveRemoteSettings(userId, DEFAULT_SETTINGS, { investments: DEFAULT_INVESTMENTS }, null);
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
  const hiddenCategoryIds = snapshot.categories.filter((c) => c.hidden).map((c) => c.id);
  const excludeFromSpendCategoryIds = snapshot.categories
    .filter((c) => c.excludeFromSpend)
    .map((c) => c.id);
  await saveRemoteSettings(
    userId,
    snapshot.settings,
    {
      investments: snapshot.investments,
      hiddenCategoryIds,
      excludeFromSpendCategoryIds,
      includeWealthInSpent: snapshot.settings.includeWealthInSpent === true,
    },
    new Date().toISOString()
  );

  // Read back from Neon and verify every count & total
  const verifiedRemote = await loadAllFromNeon(userId);
  const remoteMetrics = computeSnapshotMetrics(verifiedRemote);
  return verifyMigrationMetrics(localMetrics, remoteMetrics);
}
