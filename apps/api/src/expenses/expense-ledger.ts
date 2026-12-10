export const MAX_EXPENSE_AMOUNT = 1_000_000_000;

export type ExpenseShare = { userId: string; amount: number };

export type LedgerExpense = {
  kind: 'EXPENSE' | 'SETTLEMENT';
  amount: number;
  paidByUserId: string;
  shares: readonly ExpenseShare[];
};

export type LedgerBalance = {
  userId: string;
  paid: number;
  owed: number;
  net: number;
};

export type LedgerTransfer = { fromUserId: string; toUserId: string; amount: number };

/**
 * Splits an amount in whole đồng. Participants must already be in trip join order: the first
 * `remainder` people each carry one extra đồng, so the shares always add up to the amount.
 */
export function splitEvenly(amount: number, orderedUserIds: readonly string[]): ExpenseShare[] {
  if (!Number.isInteger(amount) || amount < 1) throw new RangeError('Amount must be a positive integer');
  if (orderedUserIds.length === 0) throw new RangeError('At least one participant is required');
  if (new Set(orderedUserIds).size !== orderedUserIds.length) {
    throw new RangeError('Participants must be unique');
  }
  const base = Math.floor(amount / orderedUserIds.length);
  const remainder = amount % orderedUserIds.length;
  return orderedUserIds.map((userId, index) => ({
    userId,
    amount: base + (index < remainder ? 1 : 0),
  }));
}

/** Net balance per user: what they paid minus what they owe. The nets of a trip sum to zero. */
export function calculateBalances(expenses: readonly LedgerExpense[]): LedgerBalance[] {
  const balances = new Map<string, LedgerBalance>();
  const entry = (userId: string): LedgerBalance => {
    let balance = balances.get(userId);
    if (!balance) {
      balance = { userId, paid: 0, owed: 0, net: 0 };
      balances.set(userId, balance);
    }
    return balance;
  };
  for (const expense of expenses) {
    entry(expense.paidByUserId).paid += expense.amount;
    for (const share of expense.shares) entry(share.userId).owed += share.amount;
  }
  for (const balance of balances.values()) balance.net = balance.paid - balance.owed;
  return [...balances.values()];
}

/**
 * Suggests who pays whom: repeatedly matches the largest debtor with the largest creditor.
 * Ties break by user id so the same ledger always gives the same suggestion.
 */
export function suggestTransfers(balances: readonly LedgerBalance[]): LedgerTransfer[] {
  const byAmountThenId = (first: { userId: string; left: number }, second: { userId: string; left: number }) =>
    second.left - first.left || first.userId.localeCompare(second.userId);
  const debtors = balances
    .filter((balance) => balance.net < 0)
    .map((balance) => ({ userId: balance.userId, left: -balance.net }));
  const creditors = balances
    .filter((balance) => balance.net > 0)
    .map((balance) => ({ userId: balance.userId, left: balance.net }));
  const transfers: LedgerTransfer[] = [];
  while (debtors.length > 0 && creditors.length > 0) {
    debtors.sort(byAmountThenId);
    creditors.sort(byAmountThenId);
    const debtor = debtors[0]!;
    const creditor = creditors[0]!;
    const amount = Math.min(debtor.left, creditor.left);
    transfers.push({ fromUserId: debtor.userId, toUserId: creditor.userId, amount });
    debtor.left -= amount;
    creditor.left -= amount;
    if (debtor.left === 0) debtors.shift();
    if (creditor.left === 0) creditors.shift();
  }
  return transfers;
}

export function totalSpent(expenses: readonly LedgerExpense[]): number {
  return expenses.reduce((total, expense) => total + (expense.kind === 'EXPENSE' ? expense.amount : 0), 0);
}
