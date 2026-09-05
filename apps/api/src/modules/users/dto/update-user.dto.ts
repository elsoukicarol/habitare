import { IsOptional, IsString, Matches } from 'class-validator';

export class UpdateUserDto {
  @IsOptional()
  @IsString()
  name?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\+\d{1,5}\s\d{4,15}$/, {
    message: 'Phone must be in format: +<country code> <number>',
  })
  phone?: string;
}
