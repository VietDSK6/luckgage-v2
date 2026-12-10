import type { CalendarDate } from '@/features/trips/domain/calendarDate';

export const MAX_EXPENSE_AMOUNT = 1_000_000_000;

export type ExpenseKind = 'expense' | 'settlement';

export type Expense = {
  id: string;
  kind: ExpenseKind;
  title: string | null;
  amount: number;
  spentOn: CalendarDate;
  note: string | null;
  paidByUserId: string;
  createdByUserId: string | null;
  shares: { userId: string; amount: number }[];
  version: number;
};

export type ExpenseBalance = {
  userId: string;
  displayName: string;
  isActiveMember: boolean;
  paid: number;
  owed: number;
  net: number;
};

export type ExpenseTransfer = { fromUserId: string; toUserId: string; amount: number };

export type TripExpenses = {
  tripId: string;
  totalSpent: number;
  expenses: Expense[];
  balances: ExpenseBalance[];
  transfers: ExpenseTransfer[];
};

export type ExpenseDraft = {
  title: string;
  amount: number;
  paidByUserId: string;
  participantUserIds: string[];
  spentOn: CalendarDate;
  note: string | null;
};

/** Formats whole đồng the way Vietnamese receipts do: 1.250.000 ₫. */
export function formatMoney(amount: number, language: 'vi' | 'en'): string {
  const digits = new Intl.NumberFormat(language === 'vi' ? 'vi-VN' : 'en-US', {
    maximumFractionDigits: 0,
  }).format(Math.abs(amount));
  // A no-break space keeps the currency sign on the same line as the number.
  return `${amount < 0 ? '−' : ''}${digits}\u00A0₫`;
}

/**
 * Reads what the user typed into the amount field. Separators of either language are ignored and
 * anything other than whole đồng in range returns null so the form can show one clear error.
 */
export function parseMoneyInput(raw: string): number | null {
  const digits = raw.replace(/[\s.,₫đ]/gi, '');
  if (!/^\d{1,10}$/.test(digits)) return null;
  const value = Number(digits);
  return value >= 1 && value <= MAX_EXPENSE_AMOUNT ? value : null;
}

/** Groups digits while the user types so long amounts stay readable. */
export function formatMoneyInput(raw: string, language: 'vi' | 'en'): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 10);
  if (!digits) return '';
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, language === 'vi' ? '.' : ',');
}

export type MyBalance = { status: 'settled' } | { status: 'owed' | 'owes'; amount: number };

export function getMyBalance(balances: readonly ExpenseBalance[], userId: string | undefined): MyBalance {
  const net = balances.find((balance) => balance.userId === userId)?.net ?? 0;
  if (net === 0) return { status: 'settled' };
  return net > 0 ? { status: 'owed', amount: net } : { status: 'owes', amount: -net };
}

/** The creator and the trip owner may change an expense; everyone else only reads it. */
export function canEditExpense(
  expense: Pick<Expense, 'createdByUserId'>,
  userId: string | undefined,
  isOwner: boolean,
): boolean {
  return isOwner || (userId !== undefined && expense.createdByUserId === userId);
}

/** Shows what one person carries when an amount is split evenly, for the form preview. */
export function previewShare(amount: number | null, participantCount: number): number | null {
  if (amount === null || participantCount < 1) return null;
  return Math.ceil(amount / participantCount);
}
