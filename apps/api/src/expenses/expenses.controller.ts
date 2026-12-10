import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';

import { CurrentUser } from '../auth/auth.decorators.js';
import { JwtAuthGuard } from '../auth/auth.guards.js';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { ProblemDetailsDto } from '../http/problem-details.dto.js';
import { CreateExpenseDto, ExpenseDto, TripExpensesDto, UpdateExpenseDto } from './expenses.dto.js';
import { ExpensesService } from './expenses.service.js';

@ApiTags('expenses')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class ExpensesController {
  constructor(@Inject(ExpensesService) private readonly expenses: ExpensesService) {}

  @Get('trips/:tripId/expenses')
  @ApiOperation({ summary: 'List shared expenses with balances and suggested transfers' })
  @ApiOkResponse({ type: TripExpensesDto })
  @ApiNotFoundResponse({ type: ProblemDetailsDto })
  list(
    @CurrentUser() user: AuthPrincipal,
    @Param('tripId', new ParseUUIDPipe()) tripId: string,
  ): Promise<TripExpensesDto> {
    return this.expenses.list(user.userId, tripId);
  }

  @Post('trips/:tripId/expenses')
  @ApiOperation({ summary: 'Record a shared expense or a settlement between two members' })
  @ApiCreatedResponse({ type: ExpenseDto })
  @ApiNotFoundResponse({ type: ProblemDetailsDto })
  @ApiUnprocessableEntityResponse({ type: ProblemDetailsDto })
  create(
    @CurrentUser() user: AuthPrincipal,
    @Param('tripId', new ParseUUIDPipe()) tripId: string,
    @Body() input: CreateExpenseDto,
  ): Promise<ExpenseDto> {
    return this.expenses.create(user.userId, tripId, input);
  }

  @Patch('trip-expenses/:expenseId')
  @ApiOperation({ summary: 'Update an expense with optimistic versioning' })
  @ApiOkResponse({ type: ExpenseDto })
  @ApiForbiddenResponse({ type: ProblemDetailsDto })
  @ApiNotFoundResponse({ type: ProblemDetailsDto })
  @ApiConflictResponse({ type: ProblemDetailsDto })
  @ApiUnprocessableEntityResponse({ type: ProblemDetailsDto })
  update(
    @CurrentUser() user: AuthPrincipal,
    @Param('expenseId', new ParseUUIDPipe()) expenseId: string,
    @Body() input: UpdateExpenseDto,
  ): Promise<ExpenseDto> {
    return this.expenses.update(user.userId, expenseId, input);
  }

  @Delete('trip-expenses/:expenseId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an expense' })
  @ApiNoContentResponse()
  @ApiForbiddenResponse({ type: ProblemDetailsDto })
  @ApiNotFoundResponse({ type: ProblemDetailsDto })
  async delete(
    @CurrentUser() user: AuthPrincipal,
    @Param('expenseId', new ParseUUIDPipe()) expenseId: string,
  ): Promise<void> {
    await this.expenses.delete(user.userId, expenseId);
  }
}
