import { describe, expect, it } from 'vitest';

import {
  calculateBalances,
  splitEvenly,
  suggestTransfers,
  totalSpent,
  type LedgerExpense,
} from './expense-ledger.js';

describe('splitEvenly', () => {
  it('gives the leftover đồng to the earliest participants so shares add up', () => {
    const shares = splitEvenly(100_000, ['a', 'b', 'c']);
    expect(shares).toEqual([
      { userId: 'a', amount: 33_334 },
      { userId: 'b', amount: 33_333 },
      { userId: 'c', amount: 33_333 },
    ]);
    expect(shares.reduce((sum, share) => sum + share.amount, 0)).toBe(100_000);
  });

  it('handles amounts smaller than the number of participants', () => {
    expect(splitEvenly(2, ['a', 'b', 'c']).map((share) => share.amount)).toEqual([1, 1, 0]);
  });

  it('rejects empty, duplicate or non-integer input', () => {
    expect(() => splitEvenly(10, [])).toThrow(RangeError);
    expect(() => splitEvenly(10, ['a', 'a'])).toThrow(RangeError);
    expect(() => splitEvenly(10.5, ['a'])).toThrow(RangeError);
    expect(() => splitEvenly(0, ['a'])).toThrow(RangeError);
  });
});

describe('calculateBalances and suggestTransfers', () => {
  const expenses: LedgerExpense[] = [
    { kind: 'EXPENSE', amount: 300_000, paidByUserId: 'an', shares: splitEvenly(300_000, ['an', 'binh', 'chi']) },
    { kind: 'EXPENSE', amount: 90_000, paidByUserId: 'binh', shares: splitEvenly(90_000, ['an', 'binh', 'chi']) },
  ];

  it('keeps every trip ledger balanced', () => {
    const balances = calculateBalances(expenses);
    expect(balances.reduce((sum, balance) => sum + balance.net, 0)).toBe(0);
    expect(balances.find((balance) => balance.userId === 'an')).toEqual({
      userId: 'an',
      paid: 300_000,
      owed: 130_000,
      net: 170_000,
    });
  });

  it('suggests the fewest transfers for a simple ledger', () => {
    expect(suggestTransfers(calculateBalances(expenses))).toEqual([
      { fromUserId: 'chi', toUserId: 'an', amount: 130_000 },
      { fromUserId: 'binh', toUserId: 'an', amount: 40_000 },
    ]);
  });

  it('clears a suggested debt once it is recorded as a settlement', () => {
    const settled: LedgerExpense[] = [
      ...expenses,
      { kind: 'SETTLEMENT', amount: 130_000, paidByUserId: 'chi', shares: [{ userId: 'an', amount: 130_000 }] },
      { kind: 'SETTLEMENT', amount: 40_000, paidByUserId: 'binh', shares: [{ userId: 'an', amount: 40_000 }] },
    ];
    expect(suggestTransfers(calculateBalances(settled))).toEqual([]);
    expect(totalSpent(settled)).toBe(390_000);
  });

  it('returns nothing for an empty ledger', () => {
    expect(calculateBalances([])).toEqual([]);
    expect(suggestTransfers([])).toEqual([]);
  });
});
