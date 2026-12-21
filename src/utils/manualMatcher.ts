import type { Transaction } from '../types';

export interface ManualMatchCandidate {
  pairKey: string; // `${manualTx.id}::${importedTx.id}`
  manualTx: Transaction;
  importedTx: Transaction;
  dayDiff: number;
}

const MS_PER_DAY = 86_400_000;

function toUtcDayNumber(isoDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || '').trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY);
}

/**
 * Finds possible duplicate pairs between manually entered transactions and
 * imported bank transactions (same type, amount within ₹0.01, date within ±2 days).
 */
export function findPossibleManualMatches(
  transactions: Transaction[],
  dismissedPairKeys: string[] = []
): ManualMatchCandidate[] {
  const dismissedSet = new Set(dismissedPairKeys);
  const manualTxs: Array<{ tx: Transaction; day: number }> = [];
  const importedTxs: Array<{ tx: Transaction; day: number }> = [];

  for (const tx of transactions) {
    const day = toUtcDayNumber(tx.date);
    if (day === null) continue;
    if (tx.source === 'manual') {
      manualTxs.push({ tx, day });
    } else {
      importedTxs.push({ tx, day });
    }
  }

  const candidates: ManualMatchCandidate[] = [];

  for (const manual of manualTxs) {
    for (const imported of importedTxs) {
      if (manual.tx.type !== imported.tx.type) continue;
      if (Math.abs(manual.tx.amount - imported.tx.amount) > 0.01) continue;

      const dayDiff = Math.abs(manual.day - imported.day);
      if (dayDiff > 2) continue;

      const pairKey = `${manual.tx.id}::${imported.tx.id}`;
      if (dismissedSet.has(pairKey)) continue;

      candidates.push({
        pairKey,
        manualTx: manual.tx,
        importedTx: imported.tx,
        dayDiff,
      });
    }
  }

  candidates.sort((a, b) => {
    if (a.dayDiff !== b.dayDiff) return a.dayDiff - b.dayDiff;
    const impCmp = b.importedTx.date.localeCompare(a.importedTx.date);
    if (impCmp !== 0) return impCmp;
    return b.manualTx.date.localeCompare(a.manualTx.date);
  });

  return candidates;
}
