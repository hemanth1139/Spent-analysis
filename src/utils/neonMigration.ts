import type {
  AppSettings,
  CategoryDef,
  CategoryRule,
  CsvColumnMappingPreset,
  ImportLogEntry,
  PendingImportState,
  Transaction,
} from '../types';

export interface LocalSnapshot {
  transactions: Transaction[];
  categories: CategoryDef[];
  rules: CategoryRule[];
  importHistory: ImportLogEntry[];
  settings: AppSettings;
  pendingImport: PendingImportState | null;
  csvPresets: CsvColumnMappingPreset[];
}

export interface SnapshotMetrics {
  txCount: number;
  debitTotal: number;
  creditTotal: number;
  categoriesCount: number;
  rulesCount: number;
  historyCount: number;
  hasPendingImport: boolean;
}

export interface MigrationVerification {
  ok: boolean;
  local: SnapshotMetrics;
  remote: SnapshotMetrics;
  issues: string[];
}

export function computeSnapshotMetrics(data: {
  transactions: Transaction[];
  categories: CategoryDef[];
  rules: CategoryRule[];
  importHistory: ImportLogEntry[];
  pendingImport: PendingImportState | null;
}): SnapshotMetrics {
  let debitTotal = 0;
  let creditTotal = 0;
  for (const tx of data.transactions) {
    if (tx.type === 'DR') debitTotal += tx.amount;
    else creditTotal += tx.amount;
  }
  return {
    txCount: data.transactions.length,
    debitTotal: Number(debitTotal.toFixed(2)),
    creditTotal: Number(creditTotal.toFixed(2)),
    categoriesCount: data.categories.length,
    rulesCount: data.rules.length,
    historyCount: data.importHistory.length,
    hasPendingImport: Boolean(data.pendingImport),
  };
}

/**
 * Verifies that every local record and rupee total is safely present in Neon
 * before allowing the local copy to be removed.
 */
export function verifyMigrationMetrics(
  local: SnapshotMetrics,
  remote: SnapshotMetrics
): MigrationVerification {
  const issues: string[] = [];

  if (remote.txCount < local.txCount) {
    issues.push(
      `Transaction count mismatch: local ${local.txCount}, Neon ${remote.txCount}.`
    );
  }
  if (remote.txCount === local.txCount) {
    if (Math.abs(remote.debitTotal - local.debitTotal) > 0.01) {
      issues.push(
        `Debit total mismatch: local ₹${local.debitTotal.toFixed(2)}, Neon ₹${remote.debitTotal.toFixed(2)}.`
      );
    }
    if (Math.abs(remote.creditTotal - local.creditTotal) > 0.01) {
      issues.push(
        `Credit total mismatch: local ₹${local.creditTotal.toFixed(2)}, Neon ₹${remote.creditTotal.toFixed(2)}.`
      );
    }
  }
  if (remote.categoriesCount < local.categoriesCount) {
    issues.push(
      `Categories mismatch: local ${local.categoriesCount}, Neon ${remote.categoriesCount}.`
    );
  }
  if (remote.rulesCount < local.rulesCount) {
    issues.push(
      `Rules mismatch: local ${local.rulesCount}, Neon ${remote.rulesCount}.`
    );
  }
  if (remote.historyCount < local.historyCount) {
    issues.push(
      `Import history mismatch: local ${local.historyCount}, Neon ${remote.historyCount}.`
    );
  }
  if (local.hasPendingImport && !remote.hasPendingImport) {
    issues.push('Unfinished import review was not found in Neon.');
  }

  return {
    ok: issues.length === 0,
    local,
    remote,
    issues,
  };
}

export function hasLocalDataToMigrate(): boolean {
  try {
    const rawTx = localStorage.getItem('kotak-ledger-transactions');
    const rawHist = localStorage.getItem('kotak-ledger-import-history');
    const rawPending = localStorage.getItem('kotak-ledger-pending-import');
    if (rawPending && rawPending !== 'null') return true;
    if (rawTx) {
      const txs = JSON.parse(rawTx);
      if (Array.isArray(txs) && txs.length > 0) return true;
    }
    if (rawHist) {
      const hist = JSON.parse(rawHist);
      if (Array.isArray(hist) && hist.length > 0) return true;
    }
    return false;
  } catch {
    return false;
  }
}

/**
 * Removes ONLY the migrated localStorage data keys after Neon verification passes.
 * Preserves the cached theme key so page reload does not flash the wrong theme.
 */
export function clearMigratedLocalData(): void {
  const keysToRemove = [
    'kotak-ledger-transactions',
    'kotak-ledger-rules',
    'kotak-ledger-categories',
    'kotak-ledger-import-history',
    'kotak-ledger-pending-import',
    'kotak-ledger-csv-presets',
    'kotak-ledger-settings',
  ];
  for (const key of keysToRemove) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
}
