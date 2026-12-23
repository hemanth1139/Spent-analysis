import type { InvestmentHolding, Transaction } from '../types';
import { getPreviousMonthKey, getTodayISO } from './format';

const DEMO_SPENDING: Array<[string, number[]]> = [
  ['Groceries', [7600, 8100, 7900, 8400, 8800, 9100]],
  ['Food & Dining', [4800, 5200, 5600, 5400, 6100, 5800]],
  ['Transportation & Travel', [3200, 4100, 2900, 3800, 6500, 3400]],
  ['Online Shopping', [4200, 3100, 6400, 5800, 2900, 7400]],
  ['Pharmacy & Healthcare', [1100, 900, 1400, 1500, 2100, 950]],
  ['Mobile & Internet', [999, 999, 999, 999, 999, 999]],
  ['Other Bills', [3800, 4100, 4000, 4200, 4300, 4400]],
  ['Entertainment & Subscriptions', [1400, 1600, 1500, 1800, 2200, 1500]],
  ['Family & Friends', [3000, 2500, 4000, 5000, 3500, 6000]],
  ['Other / Uncategorized', [500, 750, 400, 600, 450, 800]],
];

/**
 * Builds 6 months of realistic monthly-entry transactions ending in the current month.
 * Shape matches `handleSaveMonth` output: one DR record per category per month.
 */
export function buildDemoTransactions(): Transaction[] {
  const currentMonth = getTodayISO().slice(0, 7);
  const months = Array.from({ length: 6 }, (_, idx) =>
    getPreviousMonthKey(currentMonth, 5 - idx)
  );
  const txs: Transaction[] = [];
  const nowIso = new Date().toISOString();

  months.forEach((monthKey, mi) => {
    for (const [category, amounts] of DEMO_SPENDING) {
      const amount = amounts[mi] ?? 0;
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

  return txs;
}

/** Demo investments across Stocks, Mutual Funds, and LIC with 6 months of contributions. */
export function buildDemoInvestments(): InvestmentHolding[] {
  const currentMonth = getTodayISO().slice(0, 7);
  const m1 = getPreviousMonthKey(currentMonth, 1);
  const m2 = getPreviousMonthKey(currentMonth, 2);
  const m3 = getPreviousMonthKey(currentMonth, 3);
  const m4 = getPreviousMonthKey(currentMonth, 4);
  const m5 = getPreviousMonthKey(currentMonth, 5);

  return [
    {
      id: 'demo-stock-goldbees',
      name: 'GOLDBEES',
      kind: 'stock',
      amount: 14500,
      createdAt: `${m5}-10T10:00:00.000Z`,
      date: `${m5}-10`,
      contributions: [
        { id: 'demo-c-gb-1', date: `${m3}-08`, amount: 3500 },
        { id: 'demo-c-gb-2', date: `${m1}-12`, amount: 4000 },
        { id: 'demo-c-gb-3', date: `${currentMonth}-06`, amount: 3000 },
      ],
    },
    {
      id: 'demo-stock-icicibank',
      name: 'ICICIBANK',
      kind: 'stock',
      amount: 18500,
      createdAt: `${m4}-14T10:00:00.000Z`,
      date: `${m4}-14`,
      contributions: [
        { id: 'demo-c-ic-1', date: `${m2}-18`, amount: 5000 },
        { id: 'demo-c-ic-2', date: `${currentMonth}-10`, amount: 4500 },
      ],
    },
    {
      id: 'demo-stock-mon100',
      name: 'MON100',
      kind: 'stock',
      amount: 9200,
      createdAt: `${m2}-05T10:00:00.000Z`,
      date: `${m2}-05`,
      contributions: [
        { id: 'demo-c-m100-1', date: `${m1}-20`, amount: 4200 },
      ],
    },
    {
      id: 'demo-mf-parag-parikh',
      name: 'Parag Parikh Flexi Cap Fund',
      kind: 'mutual_fund',
      amount: 42000,
      createdAt: `${m5}-05T10:00:00.000Z`,
      date: `${m5}-05`,
      contributions: [
        { id: 'demo-c-pp-1', date: `${m4}-05`, amount: 7000 },
        { id: 'demo-c-pp-2', date: `${m3}-05`, amount: 7000 },
        { id: 'demo-c-pp-3', date: `${m2}-05`, amount: 7000 },
        { id: 'demo-c-pp-4', date: `${m1}-05`, amount: 7000 },
        { id: 'demo-c-pp-5', date: `${currentMonth}-05`, amount: 7000 },
      ],
    },
    {
      id: 'demo-mf-nifty50',
      name: 'UTI Nifty 50 Index Fund',
      kind: 'mutual_fund',
      amount: 24000,
      createdAt: `${m5}-15T10:00:00.000Z`,
      date: `${m5}-15`,
      contributions: [
        { id: 'demo-c-n50-1', date: `${m3}-15`, amount: 5000 },
        { id: 'demo-c-n50-2', date: `${m1}-15`, amount: 5000 },
        { id: 'demo-c-n50-3', date: `${currentMonth}-15`, amount: 5000 },
      ],
    },
    {
      id: 'demo-lic-policy',
      name: 'LIC Jeevan Anand',
      kind: 'lic',
      amount: 21232,
      createdAt: `${m4}-01T10:00:00.000Z`,
      date: `${m4}-01`,
      nextDueDate: `${m4}-01`.replace(/^\d{4}/, String(Number(currentMonth.slice(0, 4)) + 1)),
      frequency: 'annual',
    },
  ];
}
