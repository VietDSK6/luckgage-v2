import { ApiClient, ApiClientError } from '@/data/remote/ApiClient';
import type { ApiExpense, ApiTripExpenses } from '@/data/remote/apiTypes';
import type { Expense, ExpenseDraft, TripExpenses } from '@/features/expenses/domain/expenses';
import { parseCalendarDate } from '@/features/trips/domain/calendarDate';

export type ExpenseRepositoryErrorCode =
  | 'CONFLICT'
  | 'FORBIDDEN'
  | 'INVALID_MEMBER'
  | 'NOT_FOUND'
  | 'NETWORK'
  | 'REMOTE';

export class ExpenseRepositoryError extends Error {
  constructor(
    readonly code: ExpenseRepositoryErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'ExpenseRepositoryError';
  }
}

export interface ExpenseRepository {
  list(tripId: string): Promise<TripExpenses>;
  create(tripId: string, draft: ExpenseDraft): Promise<Expense>;
  update(expense: Pick<Expense, 'id' | 'version'>, draft: ExpenseDraft): Promise<Expense>;
  recordSettlement(
    tripId: string,
    input: { fromUserId: string; toUserId: string; amount: number; spentOn: string },
  ): Promise<Expense>;
  delete(expenseId: string): Promise<void>;
}

export class RemoteExpenseRepository implements ExpenseRepository {
  constructor(private readonly apiClient: ApiClient) {}

  async list(tripId: string): Promise<TripExpenses> {
    try {
      const payload = await this.apiClient.request<ApiTripExpenses>(`/trips/${tripId}/expenses`);
      if (
        !payload ||
        !Array.isArray(payload.expenses) ||
        !Array.isArray(payload.balances) ||
        !Array.isArray(payload.transfers) ||
        !Number.isInteger(payload.totalSpent)
      ) {
        throw invalidResponse();
      }
      return {
        tripId: payload.tripId,
        totalSpent: payload.totalSpent,
        expenses: payload.expenses.map(mapExpense),
        balances: payload.balances,
        transfers: payload.transfers,
      };
    } catch (error) {
      throw mapExpenseError('Could not load expenses', error);
    }
  }

  async create(tripId: string, draft: ExpenseDraft): Promise<Expense> {
    try {
      return mapExpense(
        await this.apiClient.request<ApiExpense>(`/trips/${tripId}/expenses`, {
          method: 'POST',
          body: toBody(draft),
        }),
      );
    } catch (error) {
      throw mapExpenseError('Could not add expense', error);
    }
  }

  async update(expense: Pick<Expense, 'id' | 'version'>, draft: ExpenseDraft): Promise<Expense> {
    try {
      return mapExpense(
        await this.apiClient.request<ApiExpense>(`/trip-expenses/${expense.id}`, {
          method: 'PATCH',
          body: { ...toBody(draft), version: expense.version },
        }),
      );
    } catch (error) {
      throw mapExpenseError('Could not update expense', error);
    }
  }

  async recordSettlement(
    tripId: string,
    input: { fromUserId: string; toUserId: string; amount: number; spentOn: string },
  ): Promise<Expense> {
    try {
      return mapExpense(
        await this.apiClient.request<ApiExpense>(`/trips/${tripId}/expenses`, {
          method: 'POST',
          body: {
            kind: 'SETTLEMENT',
            amount: input.amount,
            paidByUserId: input.fromUserId,
            participantUserIds: [input.toUserId],
            spentOn: input.spentOn,
          },
        }),
      );
    } catch (error) {
      throw mapExpenseError('Could not record settlement', error);
    }
  }

  async delete(expenseId: string): Promise<void> {
    try {
      await this.apiClient.request<void>(`/trip-expenses/${expenseId}`, { method: 'DELETE' });
    } catch (error) {
      throw mapExpenseError('Could not delete expense', error);
    }
  }
}

function toBody(draft: ExpenseDraft) {
  const title = draft.title.trim();
  return {
    // Settlements have no title; sending an empty one would fail validation.
    ...(title ? { title } : {}),
    amount: draft.amount,
    paidByUserId: draft.paidByUserId,
    participantUserIds: draft.participantUserIds,
    spentOn: draft.spentOn,
    note: draft.note?.trim() || null,
  };
}

function mapExpense(payload: ApiExpense): Expense {
  const spentOn = parseCalendarDate(payload?.spentOn);
  if (
    !payload?.id ||
    (payload.kind !== 'EXPENSE' && payload.kind !== 'SETTLEMENT') ||
    !Number.isInteger(payload.amount) ||
    !spentOn ||
    !payload.paidByUserId ||
    !Array.isArray(payload.shares) ||
    !Number.isInteger(payload.version)
  ) {
    throw invalidResponse();
  }
  return {
    id: payload.id,
    kind: payload.kind === 'SETTLEMENT' ? 'settlement' : 'expense',
    title: payload.title,
    amount: payload.amount,
    spentOn,
    note: payload.note,
    paidByUserId: payload.paidByUserId,
    createdByUserId: payload.createdByUserId,
    shares: payload.shares,
    version: payload.version,
  };
}

function invalidResponse(): ExpenseRepositoryError {
  return new ExpenseRepositoryError('REMOTE', 'Expense response contains invalid data');
}

function mapExpenseError(message: string, error: unknown): ExpenseRepositoryError {
  if (error instanceof ExpenseRepositoryError) return error;
  if (error instanceof ApiClientError) {
    if (error.status === 409) return new ExpenseRepositoryError('CONFLICT', message, { cause: error });
    if (error.status === 403) return new ExpenseRepositoryError('FORBIDDEN', message, { cause: error });
    if (error.status === 404) return new ExpenseRepositoryError('NOT_FOUND', message, { cause: error });
    if (error.code === 'EXPENSE_MEMBER_INVALID') {
      return new ExpenseRepositoryError('INVALID_MEMBER', message, { cause: error });
    }
    if (error.status === 0) return new ExpenseRepositoryError('NETWORK', message, { cause: error });
  }
  return new ExpenseRepositoryError('REMOTE', message, {
    cause: error instanceof Error ? error : undefined,
  });
}
