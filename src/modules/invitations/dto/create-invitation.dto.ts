import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { Role } from '../../../common/enums';

export class CreateInvitationDto {
  @IsEmail()
  @MaxLength(255)
  email: string;

  @IsEnum(Role)
  role: Role;

  @IsOptional()
  @IsUUID()
  buildingId?: string;

  @IsOptional()
  @IsUUID()
  unitId?: string;
}
