import { IsEnum, IsNotEmpty, IsString } from 'class-validator';
import { Platform } from '../../../common/enums';

export class RegisterDeviceDto {
  @IsString()
  @IsNotEmpty()
  token: string;

  @IsEnum(Platform)
  platform: Platform;
}
