import { IsEnum, IsNotEmpty, IsOptional, IsString, Allow } from 'class-validator';
import { Exclude } from 'class-transformer';
import { RequestCategory, RequestPriority } from '../../../common/enums';

export class CreateRequestDto {
  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsEnum(RequestCategory)
  category: RequestCategory;

  @IsOptional()
  @IsEnum(RequestPriority)
  priority?: RequestPriority;

  @Allow()
  @Exclude()
  photos?: any;
}
