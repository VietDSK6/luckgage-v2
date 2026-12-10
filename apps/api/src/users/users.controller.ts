import {
  Body,
  Controller,
  Get,
  Inject,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTooManyRequestsResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';

import { AdminCsrfGuard, AdminSessionGuard } from '../auth/admin-session.js';
import { AuthRateLimit, AuthRateLimitGuard } from '../auth/auth-rate-limit.guard.js';
import { CurrentUser, Roles } from '../auth/auth.decorators.js';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { UserRole } from '../generated/prisma/enums.js';
import { ProblemDetailsDto } from '../http/problem-details.dto.js';
import { AdminUserDetailDto, AdminUserDto, UserDto } from './user.dto.js';
import {
  AdminUsersPageDto,
  AdminUsersQueryDto,
  ChangePasswordDto,
  UpdateMeDto,
  UpdateUserStatusDto,
} from './users.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('users')
@ApiBearerAuth()
@Controller('me')
@UseGuards(JwtAuthGuard)
export class MeController {
  constructor(@Inject(UsersService) private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Get the current user profile' })
  @ApiOkResponse({ type: UserDto })
  @ApiUnauthorizedResponse({ type: ProblemDetailsDto })
  getCurrent(@CurrentUser() principal: AuthPrincipal): Promise<UserDto> {
    return this.usersService.getCurrent(principal.userId);
  }

  @Patch()
  @ApiOperation({ summary: 'Update the current user profile' })
  @ApiOkResponse({ type: UserDto })
  @ApiUnauthorizedResponse({ type: ProblemDetailsDto })
  @ApiUnprocessableEntityResponse({ type: ProblemDetailsDto })
  updateCurrent(
    @CurrentUser() principal: AuthPrincipal,
    @Body() input: UpdateMeDto,
  ): Promise<UserDto> {
    return this.usersService.updateCurrent(principal.userId, input);
  }

  @Post('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(AuthRateLimitGuard)
  @AuthRateLimit({
    group: 'change-password',
    windowMs: 15 * 60 * 1000,
    ipLimit: 20,
    identifierLimit: 5,
    identifierField: 'principal',
  })
  @ApiOperation({ summary: 'Change the current user password and sign out other sessions' })
  @ApiNoContentResponse()
  @ApiUnauthorizedResponse({ type: ProblemDetailsDto })
  @ApiUnprocessableEntityResponse({ type: ProblemDetailsDto })
  @ApiTooManyRequestsResponse({ type: ProblemDetailsDto })
  async changePassword(
    @CurrentUser() principal: AuthPrincipal,
    @Body() input: ChangePasswordDto,
  ): Promise<void> {
    await this.usersService.changePassword(principal, input);
  }
}

@ApiTags('admin-users')
@ApiCookieAuth('adminSession')
@Controller('admin/users')
@Roles(UserRole.ADMIN)
@UseGuards(AdminSessionGuard, RolesGuard)
export class AdminUsersController {
  constructor(@Inject(UsersService) private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List and search users' })
  @ApiOkResponse({ type: AdminUsersPageDto })
  @ApiUnauthorizedResponse({ type: ProblemDetailsDto })
  @ApiForbiddenResponse({ type: ProblemDetailsDto })
  list(@Query() query: AdminUsersQueryDto): Promise<AdminUsersPageDto> {
    return this.usersService.listAdminUsers(query);
  }

  @Get(':userId')
  @ApiOperation({ summary: 'Get a user for administration' })
  @ApiOkResponse({ type: AdminUserDetailDto })
  @ApiNotFoundResponse({ type: ProblemDetailsDto })
  get(@Param('userId', new ParseUUIDPipe()) userId: string): Promise<AdminUserDetailDto> {
    return this.usersService.getAdminUser(userId);
  }

  @Patch(':userId/status')
  @UseGuards(AdminCsrfGuard)
  @ApiHeader({ name: 'x-csrf-token', required: true })
  @ApiOperation({ summary: 'Suspend or reactivate a user' })
  @ApiOkResponse({ type: AdminUserDto })
  @ApiConflictResponse({ type: ProblemDetailsDto })
  @ApiNotFoundResponse({ type: ProblemDetailsDto })
  updateStatus(
    @CurrentUser() actor: AuthPrincipal,
    @Param('userId', new ParseUUIDPipe()) userId: string,
    @Body() input: UpdateUserStatusDto,
  ): Promise<AdminUserDto> {
    return this.usersService.updateStatus(actor, userId, input.status);
  }
}
