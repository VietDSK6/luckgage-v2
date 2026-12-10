import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { calendarDateToDate, dateToCalendarDate, isCalendarDate } from '../common/calendar-date.js';
import { PrismaService } from '../database/prisma.service.js';
import { TripExpenseKind, TripMemberRole } from '../generated/prisma/enums.js';
import { MembershipsService } from '../memberships/memberships.service.js';
import { calculateBalances, splitEvenly, suggestTransfers, totalSpent } from './expense-ledger.js';
import type {
  CreateExpenseDto,
  ExpenseBalanceDto,
  ExpenseDto,
  TripExpensesDto,
  UpdateExpenseDto,
} from './expenses.dto.js';

type ExpenseRecord = {
  id: string;
  tripId: string;
  kind: TripExpenseKind;
  title: string | null;
  amount: number;
  spentOn: Date;
  note: string | null;
  paidByUserId: string;
  createdByUserId: string | null;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  shares: Array<{ userId: string; amount: number }>;
};

type TripMemberRow = { userId: string; joinedAt: Date; removedAt: Date | null; displayName: string };

const EXPENSE_INCLUDE = { shares: { select: { userId: true, amount: true } } } as const;

@Injectable()
export class ExpensesService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(MembershipsService) private readonly memberships: MembershipsService,
  ) {}

  async list(userId: string, tripId: string): Promise<TripExpensesDto> {
    await this.memberships.requireMember(userId, tripId);
    const [expenses, members] = await Promise.all([
      this.prisma.tripExpense.findMany({
        where: { tripId },
        orderBy: [{ spentOn: 'desc' }, { createdAt: 'desc' }],
        include: EXPENSE_INCLUDE,
      }),
      this.loadMembers(tripId),
    ]);
    const ledger = expenses.map((expense) => ({
      kind: expense.kind,
      amount: expense.amount,
      paidByUserId: expense.paidByUserId,
      shares: expense.shares,
    }));
    const computed = new Map(calculateBalances(ledger).map((balance) => [balance.userId, balance]));
    const balances: ExpenseBalanceDto[] = [];
    for (const member of members) {
      const balance = computed.get(member.userId) ?? { paid: 0, owed: 0, net: 0 };
      const isActiveMember = member.removedAt === null;
      if (!isActiveMember && balance.net === 0) continue;
      balances.push({
        userId: member.userId,
        displayName: member.displayName,
        isActiveMember,
        paid: balance.paid,
        owed: balance.owed,
        net: balance.net,
      });
    }
    balances.sort((first, second) => Number(second.isActiveMember) - Number(first.isActiveMember));
    return {
      tripId,
      currency: 'VND',
      totalSpent: totalSpent(ledger),
      expenses: expenses.map(toExpenseDto),
      balances,
      transfers: suggestTransfers([...computed.values()]),
    };
  }

  async create(userId: string, tripId: string, input: CreateExpenseDto): Promise<ExpenseDto> {
    await this.memberships.requireMember(userId, tripId);
    requireValidDate(input.spentOn);
    const kind = input.kind ?? TripExpenseKind.EXPENSE;
    const title = kind === TripExpenseKind.SETTLEMENT ? null : requireTitle(input.title);
    requireSettlementShape(kind, input.paidByUserId, input.participantUserIds);
    const members = await this.loadMembers(tripId);
    const participants = orderParticipants(
      members,
      input.paidByUserId,
      input.participantUserIds,
      new Set(),
    );
    const expense = await this.prisma.tripExpense.create({
      data: {
        tripId,
        kind,
        title,
        amount: input.amount,
        spentOn: calendarDateToDate(input.spentOn),
        note: input.note?.trim() || null,
        paidByUserId: input.paidByUserId,
        createdByUserId: userId,
        shares: { create: splitEvenly(input.amount, participants) },
      },
      include: EXPENSE_INCLUDE,
    });
    return toExpenseDto(expense);
  }

  async update(userId: string, expenseId: string, input: UpdateExpenseDto): Promise<ExpenseDto> {
    const existing = await this.getEditableExpense(userId, expenseId);
    if (
      input.title === undefined &&
      input.amount === undefined &&
      input.paidByUserId === undefined &&
      input.participantUserIds === undefined &&
      input.spentOn === undefined &&
      input.note === undefined
    ) {
      throw emptyUpdate();
    }
    if (input.spentOn !== undefined) requireValidDate(input.spentOn);
    const amount = input.amount ?? existing.amount;
    const paidByUserId = input.paidByUserId ?? existing.paidByUserId;
    const participantUserIds = input.participantUserIds ?? existing.shares.map((share) => share.userId);
    requireSettlementShape(existing.kind, paidByUserId, participantUserIds);
    const alreadyOnExpense = new Set([existing.paidByUserId, ...existing.shares.map((share) => share.userId)]);
    const members = await this.loadMembers(existing.tripId);
    const participants = orderParticipants(members, paidByUserId, participantUserIds, alreadyOnExpense);

    await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.tripExpense.updateMany({
        where: { id: expenseId, version: input.version },
        data: {
          ...(input.title !== undefined && existing.kind === TripExpenseKind.EXPENSE
            ? { title: input.title }
            : {}),
          ...(input.spentOn !== undefined ? { spentOn: calendarDateToDate(input.spentOn) } : {}),
          ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
          amount,
          paidByUserId,
          version: { increment: 1 },
        },
      });
      if (updated.count !== 1) throw versionConflict();
      await transaction.tripExpenseShare.deleteMany({ where: { expenseId } });
      await transaction.tripExpenseShare.createMany({
        data: splitEvenly(amount, participants).map((share) => ({ ...share, expenseId })),
      });
    });
    return toExpenseDto(
      await this.prisma.tripExpense.findUniqueOrThrow({ where: { id: expenseId }, include: EXPENSE_INCLUDE }),
    );
  }

  async delete(userId: string, expenseId: string): Promise<void> {
    await this.getEditableExpense(userId, expenseId);
    await this.prisma.tripExpense.delete({ where: { id: expenseId } });
  }

  private async getEditableExpense(userId: string, expenseId: string): Promise<ExpenseRecord> {
    const expense = await this.prisma.tripExpense.findUnique({
      where: { id: expenseId },
      include: EXPENSE_INCLUDE,
    });
    if (!expense) throw expenseNotFound();
    let role: TripMemberRole;
    try {
      role = await this.memberships.requireMember(userId, expense.tripId);
    } catch {
      // Hide expenses of trips the caller cannot read behind the same 404.
      throw expenseNotFound();
    }
    if (role !== TripMemberRole.OWNER && expense.createdByUserId !== userId) {
      throw new ForbiddenException({
        code: 'EXPENSE_EDIT_FORBIDDEN',
        title: 'Forbidden',
        detail: 'Only the person who added this expense or the trip owner can change it.',
      });
    }
    return expense;
  }

  private async loadMembers(tripId: string): Promise<TripMemberRow[]> {
    const members = await this.prisma.tripMember.findMany({
      where: { tripId },
      orderBy: { joinedAt: 'asc' },
      select: { userId: true, joinedAt: true, removedAt: true, user: { select: { displayName: true } } },
    });
    return members.map((member) => ({
      userId: member.userId,
      joinedAt: member.joinedAt,
      removedAt: member.removedAt,
      displayName: member.user.displayName,
    }));
  }
}

/**
 * Checks payer and participants against the trip and returns participants in join order.
 * People already on an expense may stay after they leave the trip; anyone new must be active.
 */
function orderParticipants(
  members: readonly TripMemberRow[],
  paidByUserId: string,
  participantUserIds: readonly string[],
  alreadyOnExpense: ReadonlySet<string>,
): string[] {
  const byId = new Map(members.map((member) => [member.userId, member]));
  const allowed = (id: string) => {
    const member = byId.get(id);
    return member !== undefined && (member.removedAt === null || alreadyOnExpense.has(id));
  };
  if (!allowed(paidByUserId) || participantUserIds.some((id) => !allowed(id))) {
    throw new UnprocessableEntityException({
      code: 'EXPENSE_MEMBER_INVALID',
      title: 'Invalid member',
      detail: 'The payer and everyone sharing the expense must be members of this trip.',
    });
  }
  const selected = new Set(participantUserIds);
  return members.filter((member) => selected.has(member.userId)).map((member) => member.userId);
}

function requireTitle(title: string | undefined): string {
  if (!title) {
    throw new UnprocessableEntityException({
      code: 'VALIDATION_FAILED',
      title: 'Validation failed',
      detail: 'An expense needs a title.',
      fieldErrors: [{ field: 'title', code: 'REQUIRED', message: 'Enter what the money was spent on.' }],
    });
  }
  return title;
}

function requireSettlementShape(
  kind: TripExpenseKind,
  paidByUserId: string,
  participantUserIds: readonly string[],
): void {
  if (kind !== TripExpenseKind.SETTLEMENT) return;
  if (participantUserIds.length !== 1 || participantUserIds[0] === paidByUserId) {
    throw new UnprocessableEntityException({
      code: 'EXPENSE_SETTLEMENT_INVALID',
      title: 'Invalid settlement',
      detail: 'A settlement is paid by one member to exactly one other member.',
    });
  }
}

function requireValidDate(value: string): void {
  if (!isCalendarDate(value)) {
    throw new UnprocessableEntityException({
      code: 'VALIDATION_FAILED',
      title: 'Validation failed',
      detail: 'The expense date is not a valid calendar date.',
      fieldErrors: [{ field: 'spentOn', code: 'INVALID_DATE', message: 'Use a real calendar date.' }],
    });
  }
}

function toExpenseDto(expense: ExpenseRecord): ExpenseDto {
  return {
    id: expense.id,
    kind: expense.kind,
    title: expense.title,
    amount: expense.amount,
    spentOn: dateToCalendarDate(expense.spentOn),
    note: expense.note,
    paidByUserId: expense.paidByUserId,
    createdByUserId: expense.createdByUserId,
    shares: expense.shares.map((share) => ({ userId: share.userId, amount: share.amount })),
    version: expense.version,
    createdAt: expense.createdAt.toISOString(),
    updatedAt: expense.updatedAt.toISOString(),
  };
}

function expenseNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'EXPENSE_NOT_FOUND',
    title: 'Not found',
    detail: 'The expense does not exist or is not available.',
  });
}

function emptyUpdate(): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code: 'VALIDATION_FAILED',
    title: 'Validation failed',
    detail: 'At least one field must be provided.',
    fieldErrors: [{ field: 'body', code: 'AT_LEAST_ONE_FIELD_REQUIRED', message: 'Provide at least one field to update.' }],
  });
}

function versionConflict(): ConflictException {
  return new ConflictException({
    code: 'EXPENSE_VERSION_CONFLICT',
    title: 'Expense changed',
    detail: 'Someone changed this expense. Refresh and try again.',
  });
}
