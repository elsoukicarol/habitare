import { IsBoolean, IsOptional } from 'class-validator';

export class NotificationPrefsDto {
  @IsOptional()
  @IsBoolean()
  pushEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  urgentOnly?: boolean;

  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;
}
