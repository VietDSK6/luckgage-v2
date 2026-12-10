import { ApiClient, ApiClientError } from '@/data/remote/ApiClient';
import type { ApiTripExpenses } from '@/data/remote/apiTypes';
import type { CalendarDate } from '@/features/trips/domain/calendarDate';

import { ExpenseRepositoryError, RemoteExpenseRepository } from './ExpenseRepository';

function clientWith(request: jest.Mock): ApiClient {
  return { request } as unknown as ApiClient;
}

const payload: ApiTripExpenses = {
  tripId: 'trip-1',
  currency: 'VND',
  totalSpent: 90_000,
  expenses: [
    {
      id: 'expense-1',
      kind: 'EXPENSE',
      title: 'Ăn sáng',
      amount: 90_000,
      spentOn: '2026-12-20',
      note: null,
      paidByUserId: 'an',
      createdByUserId: 'an',
      shares: [
        { userId: 'an', amount: 45_000 },
        { userId: 'binh', amount: 45_000 },
      ],
      version: 1,
      createdAt: '2026-12-20T01:00:00.000Z',
      updatedAt: '2026-12-20T01:00:00.000Z',
    },
  ],
  balances: [
    { userId: 'an', displayName: 'An', isActiveMember: true, paid: 90_000, owed: 45_000, net: 45_000 },
    { userId: 'binh', displayName: 'Bình', isActiveMember: true, paid: 0, owed: 45_000, net: -45_000 },
  ],
  transfers: [{ fromUserId: 'binh', toUserId: 'an', amount: 45_000 }],
};

describe('RemoteExpenseRepository', () => {
  test('maps the trip ledger from the API', async () => {
    const request = jest.fn().mockResolvedValue(payload);
    const result = await new RemoteExpenseRepository(clientWith(request)).list('trip-1');
    expect(request).toHaveBeenCalledWith('/trips/trip-1/expenses');
    expect(result.expenses[0]).toMatchObject({ kind: 'expense', spentOn: '2026-12-20', amount: 90_000 });
    expect(result.transfers).toEqual(payload.transfers);
  });

  test('sends trimmed drafts and records settlements as one-to-one expenses', async () => {
    const request = jest.fn().mockResolvedValue(payload.expenses[0]);
    const repository = new RemoteExpenseRepository(clientWith(request));
    await repository.update({ id: 'expense-1', version: 3 }, {
      title: '  Ăn sáng  ',
      amount: 90_000,
      paidByUserId: 'an',
      participantUserIds: ['an', 'binh'],
      spentOn: '2026-12-20' as CalendarDate,
      note: '   ',
    });
    expect(request).toHaveBeenLastCalledWith('/trip-expenses/expense-1', {
      method: 'PATCH',
      body: {
        title: 'Ăn sáng',
        amount: 90_000,
        paidByUserId: 'an',
        participantUserIds: ['an', 'binh'],
        spentOn: '2026-12-20',
        note: null,
        version: 3,
      },
    });
    await repository.recordSettlement('trip-1', { fromUserId: 'binh', toUserId: 'an', amount: 45_000, spentOn: '2026-12-21' });
    expect(request).toHaveBeenLastCalledWith('/trips/trip-1/expenses', {
      method: 'POST',
      body: { kind: 'SETTLEMENT', amount: 45_000, paidByUserId: 'binh', participantUserIds: ['an'], spentOn: '2026-12-21' },
    });
  });

  test('maps conflicts, permission and member errors to stable codes', async () => {
    const problem = (status: number, code: string) =>
      new ApiClientError({ status, code, title: 'x', detail: 'x' });
    const repository = (error: Error) => new RemoteExpenseRepository(clientWith(jest.fn().mockRejectedValue(error)));
    await expect(repository(problem(409, 'EXPENSE_VERSION_CONFLICT')).delete('e')).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(repository(problem(403, 'EXPENSE_EDIT_FORBIDDEN')).delete('e')).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(repository(problem(422, 'EXPENSE_MEMBER_INVALID')).delete('e')).rejects.toMatchObject({ code: 'INVALID_MEMBER' });
    await expect(repository(problem(0, 'NETWORK_ERROR')).list('t')).rejects.toBeInstanceOf(ExpenseRepositoryError);
  });
});
