import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

import { TripExpenseKind } from '../generated/prisma/enums.js';
import { MAX_EXPENSE_AMOUNT } from './expense-ledger.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateExpenseDto {
  @ApiPropertyOptional({ enum: TripExpenseKind, enumName: 'TripExpenseKind', default: TripExpenseKind.EXPENSE })
  @IsOptional()
  @IsEnum(TripExpenseKind)
  kind: TripExpenseKind = TripExpenseKind.EXPENSE;

  @ApiPropertyOptional({ type: String, minLength: 1, maxLength: 120, description: 'Required for EXPENSE; ignored for SETTLEMENT.' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 120)
  title?: string;

  @ApiProperty({ type: Number, minimum: 1, maximum: MAX_EXPENSE_AMOUNT, description: 'Whole đồng (VND).' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_EXPENSE_AMOUNT)
  amount!: number;

  @ApiProperty({ type: String, format: 'uuid' })
  @IsUUID()
  paidByUserId!: string;

  @ApiProperty({ type: [String], format: 'uuid', minItems: 1, maxItems: 50 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  participantUserIds!: string[];

  @ApiProperty({ type: String, format: 'date', example: '2026-12-20' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  spentOn!: string;

  @ApiPropertyOptional({ type: String, maxLength: 500, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

export class UpdateExpenseDto {
  @ApiProperty({ type: Number, minimum: 1 })
  @IsInt()
  @Min(1)
  version!: number;

  @ApiPropertyOptional({ type: String, minLength: 1, maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 120)
  title?: string;

  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: MAX_EXPENSE_AMOUNT })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_EXPENSE_AMOUNT)
  amount?: number;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  @IsOptional()
  @IsUUID()
  paidByUserId?: string;

  @ApiPropertyOptional({ type: [String], format: 'uuid', minItems: 1, maxItems: 50 })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  participantUserIds?: string[];

  @ApiPropertyOptional({ type: String, format: 'date' })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  spentOn?: string;

  @ApiPropertyOptional({ type: String, maxLength: 500, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

export class ExpenseShareDto {
  @ApiProperty({ type: String, format: 'uuid' }) userId!: string;
  @ApiProperty({ type: Number }) amount!: number;
}

export class ExpenseDto {
  @ApiProperty({ type: String, format: 'uuid' }) id!: string;
  @ApiProperty({ enum: TripExpenseKind, enumName: 'TripExpenseKind' }) kind!: TripExpenseKind;
  @ApiProperty({ type: String, nullable: true }) title!: string | null;
  @ApiProperty({ type: Number }) amount!: number;
  @ApiProperty({ type: String, format: 'date' }) spentOn!: string;
  @ApiProperty({ type: String, nullable: true }) note!: string | null;
  @ApiProperty({ type: String, format: 'uuid' }) paidByUserId!: string;
  @ApiProperty({ type: String, format: 'uuid', nullable: true }) createdByUserId!: string | null;
  @ApiProperty({ type: [ExpenseShareDto] }) shares!: ExpenseShareDto[];
  @ApiProperty({ type: Number }) version!: number;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: string;
  @ApiProperty({ type: String, format: 'date-time' }) updatedAt!: string;
}

export class ExpenseBalanceDto {
  @ApiProperty({ type: String, format: 'uuid' }) userId!: string;
  @ApiProperty({ type: String }) displayName!: string;
  @ApiProperty({ type: Boolean }) isActiveMember!: boolean;
  @ApiProperty({ type: Number }) paid!: number;
  @ApiProperty({ type: Number }) owed!: number;
  @ApiProperty({ type: Number, description: 'paid − owed; positive means others owe this person.' }) net!: number;
}

export class ExpenseTransferDto {
  @ApiProperty({ type: String, format: 'uuid' }) fromUserId!: string;
  @ApiProperty({ type: String, format: 'uuid' }) toUserId!: string;
  @ApiProperty({ type: Number }) amount!: number;
}

export class TripExpensesDto {
  @ApiProperty({ type: String, format: 'uuid' }) tripId!: string;
  @ApiProperty({ type: String, enum: ['VND'] }) currency!: 'VND';
  @ApiProperty({ type: Number }) totalSpent!: number;
  @ApiProperty({ type: [ExpenseDto] }) expenses!: ExpenseDto[];
  @ApiProperty({ type: [ExpenseBalanceDto] }) balances!: ExpenseBalanceDto[];
  @ApiProperty({ type: [ExpenseTransferDto] }) transfers!: ExpenseTransferDto[];
}
