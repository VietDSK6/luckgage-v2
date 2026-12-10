import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';

import { hashPassword, verifyPassword } from '../auth/password.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { PrismaService } from '../database/prisma.service.js';
import { TripMemberRole, UserStatus } from '../generated/prisma/enums.js';
import {
  toAdminUserDto,
  toUserDto,
  type AdminUserDetailDto,
  type AdminUserDto,
  type UserDto,
} from './user.dto.js';
import type {
  AdminUsersPageDto,
  AdminUsersQueryDto,
  ChangePasswordDto,
  UpdateMeDto,
} from './users.dto.js';

const SAFE_USER_SELECT = {
  id: true,
  email: true,
  displayName: true,
  role: true,
  status: true,
  locale: true,
  createdAt: true,
  updatedAt: true,
  lastLoginAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async getCurrent(userId: string): Promise<UserDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: SAFE_USER_SELECT,
    });
    if (!user) {
      throw userNotFound();
    }
    return toUserDto(user);
  }

  async updateCurrent(userId: string, input: UpdateMeDto): Promise<UserDto> {
    if (input.displayName === undefined && input.locale === undefined) {
      throw new UnprocessableEntityException({
        code: 'VALIDATION_FAILED',
        title: 'Validation failed',
        detail: 'At least one profile field must be provided.',
        fieldErrors: [
          {
            field: 'body',
            code: 'AT_LEAST_ONE_FIELD_REQUIRED',
            message: 'Provide displayName or locale.',
          },
        ],
      });
    }
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.displayName !== undefined ? { displayName: input.displayName } : {}),
        ...(input.locale !== undefined ? { locale: input.locale } : {}),
      },
      select: SAFE_USER_SELECT,
    });
    return toUserDto(user);
  }

  /** Replaces the password and signs out every other session; the caller's session family stays. */
  async changePassword(principal: AuthPrincipal, input: ChangePasswordDto): Promise<void> {
    const user = await this.prisma.user.findUnique({
      where: { id: principal.userId },
      select: { passwordHash: true },
    });
    if (!user) throw userNotFound();
    if (!(await verifyPassword(user.passwordHash, input.currentPassword))) {
      throw passwordProblem('CURRENT_PASSWORD_INVALID', 'currentPassword', 'The current password is incorrect.');
    }
    if (input.newPassword === input.currentPassword) {
      throw passwordProblem('PASSWORD_UNCHANGED', 'newPassword', 'Choose a password different from the current one.');
    }
    const passwordHash = await hashPassword(input.newPassword);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: principal.userId }, data: { passwordHash } }),
      this.prisma.authSession.updateMany({
        where: { userId: principal.userId, revokedAt: null, familyId: { not: principal.sessionFamilyId } },
        data: { revokedAt: new Date() },
      }),
    ]);
  }

  async listAdminUsers(query: AdminUsersQueryDto): Promise<AdminUsersPageDto> {
    const where = {
      ...(query.search
        ? {
          OR: [
            { email: { contains: query.search, mode: 'insensitive' as const } },
            { displayName: { contains: query.search, mode: 'insensitive' as const } },
          ],
          }
        : {}),
      ...(query.role ? { role: query.role } : {}),
      ...(query.status ? { status: query.status } : {}),
    };
    const orderBy = query.sort.startsWith('-')
      ? { [query.sort.slice(1)]: 'desc' as const }
      : { [query.sort]: 'asc' as const };
    const [users, totalItems] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        orderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        select: SAFE_USER_SELECT,
      }),
      this.prisma.user.count({ where }),
    ]);
    return {
      items: users.map(toAdminUserDto),
      page: query.page,
      pageSize: query.pageSize,
      totalItems,
      totalPages: Math.ceil(totalItems / query.pageSize),
    };
  }

  async getAdminUser(userId: string): Promise<AdminUserDetailDto> {
    const now = new Date();
    const [user, ownedTripCount, activeMembershipCount, activeSessionCount, latestSession] =
      await this.prisma.$transaction([
        this.prisma.user.findUnique({ where: { id: userId }, select: SAFE_USER_SELECT }),
        this.prisma.tripMember.count({
          where: { userId, role: TripMemberRole.OWNER, removedAt: null },
        }),
        this.prisma.tripMember.count({ where: { userId, removedAt: null } }),
        this.prisma.authSession.count({
          where: { userId, revokedAt: null, expiresAt: { gt: now } },
        }),
        this.prisma.authSession.aggregate({
          where: { userId },
          _max: { createdAt: true, lastUsedAt: true },
        }),
      ]);
    if (!user) {
      throw userNotFound();
    }
    const sessionDates = [latestSession._max.lastUsedAt, latestSession._max.createdAt].filter(
      (value): value is Date => value instanceof Date,
    );
    return {
      ...toAdminUserDto(user),
      ownedTripCount,
      activeMembershipCount,
      activeSessionCount,
      lastSessionActivityAt:
        sessionDates.length > 0
          ? new Date(Math.max(...sessionDates.map((value) => value.getTime()))).toISOString()
          : null,
    };
  }

  async updateStatus(
    actor: AuthPrincipal,
    userId: string,
    status: UserStatus,
  ): Promise<AdminUserDto> {
    if (actor.userId === userId && status === UserStatus.SUSPENDED) {
      throw new ConflictException({
        code: 'ADMIN_SELF_SUSPEND_FORBIDDEN',
        title: 'Conflict',
        detail: 'An admin cannot suspend their own account.',
      });
    }

    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!existing) {
      throw userNotFound();
    }
    const updated = await this.prisma.$transaction(async (transaction) => {
      const user = await transaction.user.update({
        where: { id: userId },
        data: { status },
        select: SAFE_USER_SELECT,
      });
      if (status === UserStatus.SUSPENDED) {
        await transaction.authSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return user;
    });
    return toAdminUserDto(updated);
  }
}

function userNotFound(): NotFoundException {
  return new NotFoundException({
    code: 'USER_NOT_FOUND',
    title: 'Not found',
    detail: 'The requested user does not exist.',
  });
}

function passwordProblem(code: string, field: string, message: string): UnprocessableEntityException {
  return new UnprocessableEntityException({
    code,
    title: 'Validation failed',
    detail: message,
    fieldErrors: [{ field, code, message }],
  });
}
