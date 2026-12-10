import {
  canEditExpense,
  formatMoney,
  formatMoneyInput,
  getMyBalance,
  parseMoneyInput,
  previewShare,
} from './expenses';

describe('expense money helpers', () => {
  test('formats whole đồng with the separators of each language', () => {
    expect(formatMoney(1_250_000, 'vi')).toBe('1.250.000\u00A0₫');
    expect(formatMoney(1_250_000, 'en')).toBe('1,250,000\u00A0₫');
    expect(formatMoney(-45_000, 'vi')).toBe('−45.000\u00A0₫');
  });

  test('parses typed amounts with either separator and rejects out-of-range values', () => {
    expect(parseMoneyInput('450.000')).toBe(450_000);
    expect(parseMoneyInput('450,000 ₫')).toBe(450_000);
    expect(parseMoneyInput(' 1 000 ')).toBe(1_000);
    expect(parseMoneyInput('')).toBeNull();
    expect(parseMoneyInput('0')).toBeNull();
    expect(parseMoneyInput('12a')).toBeNull();
    expect(parseMoneyInput('1000000001')).toBeNull();
  });

  test('groups digits while typing', () => {
    expect(formatMoneyInput('0045000', 'vi')).toBe('45.000');
    expect(formatMoneyInput('1250000', 'en')).toBe('1,250,000');
    expect(formatMoneyInput('abc', 'vi')).toBe('');
  });

  test('describes the current user balance', () => {
    const balances = [
      { userId: 'an', displayName: 'An', isActiveMember: true, paid: 300_000, owed: 100_000, net: 200_000 },
      { userId: 'binh', displayName: 'Bình', isActiveMember: true, paid: 0, owed: 200_000, net: -200_000 },
      { userId: 'chi', displayName: 'Chi', isActiveMember: true, paid: 0, owed: 0, net: 0 },
    ];
    expect(getMyBalance(balances, 'an')).toEqual({ status: 'owed', amount: 200_000 });
    expect(getMyBalance(balances, 'binh')).toEqual({ status: 'owes', amount: 200_000 });
    expect(getMyBalance(balances, 'chi')).toEqual({ status: 'settled' });
    expect(getMyBalance(balances, undefined)).toEqual({ status: 'settled' });
  });

  test('allows edits only by the creator or the trip owner', () => {
    expect(canEditExpense({ createdByUserId: 'an' }, 'an', false)).toBe(true);
    expect(canEditExpense({ createdByUserId: 'an' }, 'binh', false)).toBe(false);
    expect(canEditExpense({ createdByUserId: null }, 'binh', true)).toBe(true);
  });

  test('previews the largest share of an even split', () => {
    expect(previewShare(100_000, 3)).toBe(33_334);
    expect(previewShare(null, 3)).toBeNull();
    expect(previewShare(100_000, 0)).toBeNull();
  });
});
