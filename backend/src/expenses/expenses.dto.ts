import { IsDateString, IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ExpensePaymentMethod } from '../schemas/expense.schema';

export class CreateExpenseDto {
  @IsDateString()
  date: string;

  @IsString()
  category: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  amount: number;

  @IsEnum(ExpensePaymentMethod)
  paymentMethod: ExpensePaymentMethod;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  receiptUrl?: string;
}

export class CashReconciliationDto {
  @IsString()
  date: string; // YYYY-MM-DD

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  openingCash: number;

  @Type(() => Number)
  @IsNumber()
  @Min(0)
  actualClosingCash: number;

  @IsOptional()
  @IsString()
  note?: string;
}
