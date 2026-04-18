import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AdminService } from './admin.service';
import { AdminController } from './admin.controller';
import { User } from '../users/entities/user.entity';
import { Building } from '../buildings/entities/building.entity';
import { Unit } from '../buildings/entities/unit.entity';
import { UsersModule } from '../users/users.module';
import { BuildingsModule } from '../buildings/buildings.module';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, Building, Unit]),
    UsersModule,
    BuildingsModule,
    AuthModule,
  ],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
