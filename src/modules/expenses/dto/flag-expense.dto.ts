import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class FlagExpenseDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  notes?: string;
}
