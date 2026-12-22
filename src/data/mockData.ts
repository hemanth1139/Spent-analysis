import type { Transaction } from '../types';
import { getPreviousMonthKey, getTodayISO } from '../utils/format';

export function createMockTransactions(): Transaction[] {
  const nowIso = new Date().toISOString();
  const currentMonth = getTodayISO().slice(0, 7);
  const prevMonth = getPreviousMonthKey(currentMonth, 1);
  const twoMonthsAgo = getPreviousMonthKey(currentMonth, 2);

  const months: Array<{
    monthKey: string;
    income: number;
    entries: Array<{ category: string; amount: number; day: string }>;
  }> = [
    {
      monthKey: twoMonthsAgo,
      income: 42000,
      entries: [
        { category: 'Groceries & Essentials', amount: 6450, day: '05' },
        { category: 'Food & Dining', amount: 3120, day: '10' },
        { category: 'Travel', amount: 1850, day: '12' },
        { category: 'Mobile & Recharge', amount: 599, day: '14' },
        { category: 'Insurance & LIC', amount: 1514, day: '15' },
        { category: 'Investments', amount: 2600, day: '18' },
        { category: 'Shopping & Electronics', amount: 2490, day: '22' },
      ],
    },
    {
      monthKey: prevMonth,
      income: 45000,
      entries: [
        { category: 'Groceries & Essentials', amount: 7100, day: '04' },
        { category: 'Food & Dining', amount: 3890, day: '09' },
        { category: 'Travel', amount: 2240, day: '11' },
        { category: 'Health & Medical', amount: 1450, day: '13' },
        { category: 'Insurance & LIC', amount: 1514, day: '15' },
        { category: 'Investments', amount: 3100, day: '18' },
        { category: 'Entertainment & Movies', amount: 780, day: '20' },
      ],
    },
    {
      monthKey: currentMonth,
      income: 45000,
      entries: [
        { category: 'Groceries & Essentials', amount: 6820, day: '03' },
        { category: 'Food & Dining', amount: 2940, day: '07' },
        { category: 'Travel', amount: 1620, day: '10' },
        { category: 'Shopping & Electronics', amount: 4299, day: '12' },
        { category: 'Mobile & Recharge', amount: 599, day: '14' },
        { category: 'Insurance & LIC', amount: 1514, day: '15' },
        { category: 'Investments', amount: 3100, day: '18' },
      ],
    },
  ];

  const txs: Transaction[] = [];

  for (const m of months) {
    txs.push({
      id: `mock|${m.monthKey}|Income / Credits`,
      date: `${m.monthKey}-01`,
      monthKey: m.monthKey,
      description: 'Monthly salary / income (Mock)',
      merchant: 'Income / Credits',
      refNo: '',
      amount: m.income,
      type: 'CR',
      category: 'Income / Credits',
      source: 'manual',
      paymentMode: 'Other Bank',
      manualCategory: true,
      createdAt: nowIso,
    });

    for (const item of m.entries) {
      txs.push({
        id: `mock|${m.monthKey}|${item.category}`,
        date: `${m.monthKey}-${item.day}`,
        monthKey: m.monthKey,
        description: `Monthly ${item.category} (Mock)`,
        merchant: item.category,
        refNo: '',
        amount: item.amount,
        type: 'DR',
        category: item.category,
        source: 'manual',
        paymentMode: 'UPI',
        manualCategory: true,
        createdAt: nowIso,
      });
    }
  }

  return txs.sort((a, b) => b.date.localeCompare(a.date));
}
