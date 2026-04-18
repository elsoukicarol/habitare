import { IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';

export class AdminCreateBuildingDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  country: string;

  @IsString()
  @IsNotEmpty()
  city: string;

  @IsString()
  @IsNotEmpty()
  address: string;

  @IsUUID()
  ownerId: string;

  @IsOptional()
  @IsUUID()
  maintainerId?: string;
}
