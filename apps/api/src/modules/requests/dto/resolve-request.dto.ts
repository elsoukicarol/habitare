import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class ResolveRequestDto {
  @IsString()
  @MinLength(20)
  @MaxLength(2000)
  notes: string;

  @IsOptional()
  @IsBoolean()
  @Transform(({ value }) => value === 'true' || value === true)
  autoGeneratePdf?: boolean;
}
