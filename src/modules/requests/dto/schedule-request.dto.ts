import { IsDateString, IsOptional, IsString } from 'class-validator';

export class ProposeScheduleDto {
  @IsDateString()
  proposedDate: string;

  @IsOptional()
  @IsString()
  notes?: string;
}

export class CounterProposeScheduleDto {
  @IsDateString()
  proposedDate: string;

  @IsOptional()
  @IsString()
  notes?: string;
}
