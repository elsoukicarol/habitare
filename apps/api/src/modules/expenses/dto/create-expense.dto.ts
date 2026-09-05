import {
  IsEnum,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  Allow,
} from 'class-validator';
import { Type, Exclude } from 'class-transformer';
import { ExpenseCategory } from '../../../common/enums';

export class CreateExpenseDto {
  @IsUUID()
  buildingId: string;

  @IsOptional()
  @IsUUID()
  requestId?: string;

  @IsEnum(ExpenseCategory)
  category: ExpenseCategory;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsNumber()
  @Min(0)
  @Type(() => Number)
  amount: number;

  @IsString()
  @IsNotEmpty()
  date: string;

  @Allow()
  @Exclude()
  receipt?: any;
}
