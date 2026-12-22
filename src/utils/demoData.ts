import type { InvestmentHolding, Transaction } from '../types';
import { generateId } from './format';

const DEMO_MONTHS = ['2026-10', '2026-11', '2026-12'];

// [category, amount] spending totals per month (index aligns with DEMO_MONTHS)
const DEMO_SPENDING: Array<[string, number[]]> = [
  ['Groceries', [8200, 8600, 9100]],
  ['Food & Dining', [5400, 6100, 5800]],
  ['Transportation & Travel', [0, 12500, 3200]],
  ['Online Shopping', [7800, 2400, 11500]],
  ['Pharmacy & Healthcare', [1500, 2200, 900]],
  ['Mobile & Internet', [999, 999, 999]],
  ['Other Bills', [4200, 4300, 4400]],
  ['Entertainment & Subscriptions', [1800, 2400, 1500]],
  ['Family & Friends', [5000, 3500, 6000]],
  ['Insurance', [0, 0, 21232]],
  ['Investments', [15000, 0, 8000]],
  ['Other / Uncategorized', [600, 350, 800]],
];

// Sample ledger transactions (individual entries with descriptions)
const DEMO_LEDGER: Array<{
  date: string;
  amount: number;
  type: 'DR' | 'CR';
  category: string;
  description: string;
}> = [
  { date: '2026-10-05', amount: 640, type: 'DR', category: 'Food & Dining', description: 'Swiggy order — dinner' },
  { date: '2026-10-12', amount: 15000, type: 'CR', category: 'Freelancing', description: 'Upwork project payout' },
  { date: '2026-11-03', amount: 240, type: 'CR', category: 'Cashback Earned', description: 'Amazon Pay cashback' },
  { date: '2026-11-20', amount: 3200, type: 'DR', category: 'Online Shopping', description: 'Amazon — headphones' },
  { date: '2026-12-02', amount: 2000, type: 'CR', category: 'Pocket Money', description: 'Monthly pocket money' },
  { date: '2026-12-15', amount: 850, type: 'DR', category: 'Pharmacy & Healthcare', description: 'Apollo Pharmacy — medicines' },
];

const DEMO_INCOME = [85000, 88000, 92000];

/**
 * Builds realistic monthly-entry transactions for the last 3 months.
 * Shape matches `handleSaveMonth` output: one DR/CR record per category per month.
 */
export function buildDemoTransactions(): Transaction[] {
  const txs: Transaction[] = [];
  const nowIso = new Date().toISOString();

  DEMO_MONTHS.forEach((monthKey, mi) => {
    const income = DEMO_INCOME[mi];
    txs.push({
      id: `monthly|${monthKey}|Other Income`,
      date: `${monthKey}-01`,
      monthKey,
      amount: income,
      type: 'CR',
      category: 'Other Income',
      createdAt: nowIso,
    });

    for (const [category, amounts] of DEMO_SPENDING) {
      const amount = amounts[mi];
      if (!amount) continue;
      txs.push({
        id: `monthly|${monthKey}|${category}`,
        date: `${monthKey}-01`,
        monthKey,
        amount: Math.abs(amount),
        type: 'DR',
        category,
        createdAt: nowIso,
      });
    }
  });

  for (const [i, entry] of DEMO_LEDGER.entries()) {
    txs.push({
      id: `tx|demo-${i}`,
      date: entry.date,
      monthKey: entry.date.slice(0, 7),
      amount: entry.amount,
      type: entry.type,
      category: entry.category,
      description: entry.description,
      entryKind: 'ledger',
      createdAt: nowIso,
    });
  }

  return txs;
}

/** Demo investments with a couple of dated contribution histories. */
export function buildDemoInvestments(): InvestmentHolding[] {
  return [
    {
      id: 'demo-stock-goldbees',
      name: 'GOLDBEES',
      kind: 'stock',
      amount: 6431.54,
      createdAt: '2026-08-14T10:00:00.000Z',
      date: '2026-08-14',
      contributions: [
        { id: generateId('demo-contrib'), date: '2026-10-05', amount: 2500 },
        { id: generateId('demo-contrib'), date: '2026-11-18', amount: 2500 },
      ],
    },
    {
      id: 'demo-stock-icicibank',
      name: 'ICICIBANK',
      kind: 'stock',
      amount: 3877.25,
      createdAt: '2026-09-02T10:00:00.000Z',
      date: '2026-09-02',
      contributions: [
        { id: generateId('demo-contrib'), date: '2026-10-22', amount: 2500 },
      ],
    },
    {
      id: 'demo-mf-parag-parikh',
      name: 'Parag Parikh Flexi Cap Fund - Direct Plan',
      kind: 'mutual_fund',
      amount: 14999.67,
      createdAt: '2026-07-10T10:00:00.000Z',
      date: '2026-07-10',
      contributions: [
        { id: generateId('demo-contrib'), date: '2026-09-15', amount: 5000 },
        { id: generateId('demo-contrib'), date: '2026-11-05', amount: 5000 },
      ],
    },
    {
      id: 'demo-lic-policy',
      name: 'LIC Policy',
      kind: 'lic',
      amount: 21232,
      createdAt: '2025-04-01T10:00:00.000Z',
      date: '2025-04-01',
    },
  ];
}
