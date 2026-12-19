import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

import { AdminDashboardService } from '../../src/admin-dashboard/admin-dashboard.service.js';
import { AppModule } from '../../src/app.module.js';
import { AuthRateLimitGuard } from '../../src/auth/auth-rate-limit.guard.js';
import { configureApplication } from '../../src/bootstrap.js';
import { PrismaService } from '../../src/database/prisma.service.js';

type Session = {
  user: { id: string };
  accessToken: string;
  refreshToken: string;
};

const PASSWORD = 'integration-test-password';

describe('Shared expenses and profile database integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    assertIntegrationDatabase();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideGuard(AuthRateLimitGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = module.createNestApplication();
    configureApplication(app);
    await app.init();
    prisma = app.get(PrismaService);
    await clearDomainData(prisma);
  });

  afterEach(async () => {
    await clearDomainData(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  it('splits expenses, balances the trip and clears debts with a settlement', async () => {
    const owner = await register('expense-owner@example.com');
    const member = await register('expense-member@example.com');
    const third = await register('expense-third@example.com');
    const outsider = await register('expense-outsider@example.com');
    const tripId = await createTripWith(owner, [member, third]);

    const created = await api(owner).post(`/api/v1/trips/${tripId}/expenses`).send({
      title: 'Thuê xe máy',
      amount: 100_000,
      paidByUserId: owner.user.id,
      participantUserIds: [third.user.id, member.user.id, owner.user.id],
      spentOn: offsetDate(10),
    }).expect(201);
    // Join order decides who carries the leftover đồng, not the order sent by the client.
    expect(created.body.shares).toEqual([
      { userId: owner.user.id, amount: 33_334 },
      { userId: member.user.id, amount: 33_333 },
      { userId: third.user.id, amount: 33_333 },
    ]);

    await api(member).post(`/api/v1/trips/${tripId}/expenses`).send({
      title: 'Ăn tối',
      amount: 60_000,
      paidByUserId: member.user.id,
      participantUserIds: [owner.user.id, member.user.id],
      spentOn: offsetDate(10),
    }).expect(201);

    const summary = await api(third).get(`/api/v1/trips/${tripId}/expenses`).expect(200);
    expect(summary.body.totalSpent).toBe(160_000);
    expect(summary.body.expenses).toHaveLength(2);
    const balances = summary.body.balances as Array<{ net: number }>;
    expect(balances.reduce((sum, balance) => sum + balance.net, 0)).toBe(0);
    expect(summary.body.transfers).toEqual([
      { fromUserId: third.user.id, toUserId: owner.user.id, amount: 33_333 },
      { fromUserId: member.user.id, toUserId: owner.user.id, amount: 3_333 },
    ]);

    await api(outsider).get(`/api/v1/trips/${tripId}/expenses`).expect(404);
    const invalidMember = await api(owner).post(`/api/v1/trips/${tripId}/expenses`).send({
      title: 'Không hợp lệ',
      amount: 10_000,
      paidByUserId: owner.user.id,
      participantUserIds: [outsider.user.id],
      spentOn: offsetDate(10),
    }).expect(422);
    expect(invalidMember.body.code).toBe('EXPENSE_MEMBER_INVALID');
    await api(owner).post(`/api/v1/trips/${tripId}/expenses`).send({
      kind: 'SETTLEMENT',
      amount: 10_000,
      paidByUserId: owner.user.id,
      participantUserIds: [owner.user.id],
      spentOn: offsetDate(10),
    }).expect(422);

    await api(third).post(`/api/v1/trips/${tripId}/expenses`).send({
      kind: 'SETTLEMENT',
      amount: 33_333,
      paidByUserId: third.user.id,
      participantUserIds: [owner.user.id],
      spentOn: offsetDate(11),
    }).expect(201);
    await api(member).post(`/api/v1/trips/${tripId}/expenses`).send({
      kind: 'SETTLEMENT',
      amount: 3_333,
      paidByUserId: member.user.id,
      participantUserIds: [owner.user.id],
      spentOn: offsetDate(11),
    }).expect(201);
    const settled = await api(owner).get(`/api/v1/trips/${tripId}/expenses`).expect(200);
    expect(settled.body.transfers).toEqual([]);
    expect(settled.body.totalSpent).toBe(160_000);

    const dashboard = app.get(AdminDashboardService);
    await prisma.trip.update({ where: { id: tripId }, data: { latitude: 21.0285, longitude: 105.8542, countryCode: 'VN' } });
    const before = await dashboard.getSummary();
    expect(before.days).toHaveLength(90);
    expect(before.days.at(-1)).toMatchObject({ trips: 1, users: 4 });
    expect(before.joinsLast7Days).toBe(2);
    expect(before.provinces).toEqual([{ id: 'ha-noi', count: 1 }]);
    expect(before.departures).toMatchObject([{ members: 3, packed: 0, total: 0 }]);
    expect(JSON.stringify(before)).not.toContain('105.8542');
    await prisma.trip.update({ where: { id: tripId }, data: { startDate: new Date(offsetDate(-1)) } });
    const recap = await api(owner).get('/api/v1/me/travel-stats').expect(200);
    expect(recap.body.trips[0]).toMatchObject({ id: tripId, totalSpent: 160_000, countryCode: 'VN' });
    expect(recap.body.trips[0].companions).toHaveLength(2);
    expect(recap.body.trips[0].companions).toContainEqual(expect.objectContaining({ id: third.user.id }));
    const hidden = await api(outsider).get('/api/v1/me/travel-stats').expect(200);
    expect(hidden.body.trips).toEqual([]);

    await api(owner).delete(`/api/v1/trips/${tripId}`).expect(204);
    await expect(prisma.tripExpense.count()).resolves.toBe(0);
    await expect(prisma.tripExpenseShare.count()).resolves.toBe(0);
  });

  it('limits edits to the creator or owner and detects stale versions', async () => {
    const owner = await register('expense-edit-owner@example.com');
    const member = await register('expense-edit-member@example.com');
    const third = await register('expense-edit-third@example.com');
    const tripId = await createTripWith(owner, [member, third]);
    const expense = await api(member).post(`/api/v1/trips/${tripId}/expenses`).send({
      title: 'Vé tham quan',
      amount: 90_000,
      paidByUserId: member.user.id,
      participantUserIds: [owner.user.id, member.user.id, third.user.id],
      spentOn: offsetDate(10),
    }).expect(201);
    const expenseId = expense.body.id as string;

    const forbidden = await api(third).patch(`/api/v1/trip-expenses/${expenseId}`)
      .send({ version: 1, amount: 1 }).expect(403);
    expect(forbidden.body.code).toBe('EXPENSE_EDIT_FORBIDDEN');
    await api(third).delete(`/api/v1/trip-expenses/${expenseId}`).expect(403);

    const edited = await api(member).patch(`/api/v1/trip-expenses/${expenseId}`)
      .send({ version: 1, amount: 120_000, participantUserIds: [owner.user.id, member.user.id] })
      .expect(200);
    expect(edited.body).toMatchObject({ version: 2, amount: 120_000 });
    expect(edited.body.shares).toHaveLength(2);
    const stale = await api(owner).patch(`/api/v1/trip-expenses/${expenseId}`)
      .send({ version: 1, title: 'Cũ' }).expect(409);
    expect(stale.body.code).toBe('EXPENSE_VERSION_CONFLICT');

    // A member who leaves keeps their balance visible; they stay on existing expenses only.
    await api(owner).delete(`/api/v1/trips/${tripId}/members/${member.user.id}`).expect(204);
    const afterLeaving = await api(owner).get(`/api/v1/trips/${tripId}/expenses`).expect(200);
    expect(afterLeaving.body.balances).toContainEqual(expect.objectContaining({
      userId: member.user.id,
      isActiveMember: false,
      net: 60_000,
    }));
    await api(owner).patch(`/api/v1/trip-expenses/${expenseId}`)
      .send({ version: 2, title: 'Vé tham quan Bà Nà' }).expect(200);
    await api(owner).post(`/api/v1/trips/${tripId}/expenses`).send({
      title: 'Không còn là thành viên',
      amount: 1_000,
      paidByUserId: member.user.id,
      participantUserIds: [owner.user.id],
      spentOn: offsetDate(10),
    }).expect(422);
    await api(owner).delete(`/api/v1/trip-expenses/${expenseId}`).expect(204);
  });

  it('changes the display name and password while keeping only the current session', async () => {
    const first = await register('profile-user@example.com');
    const second = await login('profile-user@example.com', PASSWORD);

    const renamed = await api(first).patch('/api/v1/me').send({ displayName: '  Minh Anh  ' }).expect(200);
    expect(renamed.body.displayName).toBe('Minh Anh');

    const wrong = await api(first).post('/api/v1/me/password')
      .send({ currentPassword: 'not-the-password', newPassword: 'a-brand-new-password' })
      .expect(422);
    expect(wrong.body.code).toBe('CURRENT_PASSWORD_INVALID');
    expect(wrong.body.fieldErrors[0].field).toBe('currentPassword');
    await api(first).post('/api/v1/me/password')
      .send({ currentPassword: PASSWORD, newPassword: PASSWORD })
      .expect(422);
    await api(first).post('/api/v1/me/password')
      .send({ currentPassword: PASSWORD, newPassword: 'short' })
      .expect(422);

    await api(first).post('/api/v1/me/password')
      .send({ currentPassword: PASSWORD, newPassword: 'a-brand-new-password' })
      .expect(204);

    await request(app.getHttpServer()).post('/api/v1/auth/refresh')
      .send({ refreshToken: second.refreshToken }).expect(401);
    await request(app.getHttpServer()).post('/api/v1/auth/refresh')
      .send({ refreshToken: first.refreshToken }).expect(200);
    await request(app.getHttpServer()).post('/api/v1/auth/login')
      .send({ email: 'profile-user@example.com', password: PASSWORD }).expect(401);
    await login('profile-user@example.com', 'a-brand-new-password');
  });

  async function createTripWith(owner: Session, members: Session[]): Promise<string> {
    const trip = await api(owner).post('/api/v1/trips').send(tripInput()).expect(201);
    const invite = await api(owner).post(`/api/v1/trips/${trip.body.id}/invites`)
      .send({ expiresInHours: 24, maxUses: members.length }).expect(201);
    for (const member of members) {
      await api(member).post('/api/v1/trip-invites/join').send({ code: invite.body.code }).expect(200);
    }
    return trip.body.id as string;
  }

  function api(session: Session) {
    const authorize = (test: request.Test) => test.set('authorization', `Bearer ${session.accessToken}`);
    return {
      get: (path: string) => authorize(request(app.getHttpServer()).get(path)),
      post: (path: string) => authorize(request(app.getHttpServer()).post(path)),
      patch: (path: string) => authorize(request(app.getHttpServer()).patch(path)),
      delete: (path: string) => authorize(request(app.getHttpServer()).delete(path)),
    };
  }

  async function register(email: string): Promise<Session> {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: PASSWORD, displayName: email.split('@')[0], locale: 'vi' })
      .expect(201);
    return response.body as Session;
  }

  async function login(email: string, password: string): Promise<Session> {
    const response = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password })
      .expect(200);
    return response.body as Session;
  }
});

function tripInput() {
  return {
    name: 'Expense trip',
    destination: {
      label: 'Da Nang, Vietnam',
      latitude: 16.0678,
      longitude: 108.2208,
      timezone: 'Asia/Ho_Chi_Minh',
      countryCode: 'VN',
    },
    startDate: offsetDate(10),
    endDate: offsetDate(12),
    tripType: 'BEACH',
  };
}

function offsetDate(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

async function clearDomainData(prisma: PrismaService): Promise<void> {
  await prisma.trip.deleteMany();
  await prisma.authSession.deleteMany();
  await prisma.user.deleteMany();
}

function assertIntegrationDatabase(): void {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL is required for integration tests.');
  const databaseName = new URL(databaseUrl).pathname.slice(1);
  if (!databaseName.endsWith('_integration')) {
    throw new Error('Refusing to clear a database not suffixed with _integration.');
  }
}
