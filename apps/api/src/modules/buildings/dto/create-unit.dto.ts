import { IsNotEmpty, IsNumber, IsOptional, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class CreateUnitDto {
  @IsString()
  @IsNotEmpty()
  unitNumber: string;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  floor?: number;

  @IsOptional()
  @IsNumber()
  @Type(() => Number)
  monthlyRent?: number;
}
