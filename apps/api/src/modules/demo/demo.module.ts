import { Module } from '@nestjs/common';
import { AnnouncementsModule } from '../announcements/announcements.module';
import { BuildingsModule } from '../buildings/buildings.module';
import { ExpensesModule } from '../expenses/expenses.module';
import { RequestsModule } from '../requests/requests.module';
import { UsersModule } from '../users/users.module';
import { DemoController } from './demo.controller';
import { DemoSeedService } from './demo-seed.service';

@Module({
  imports: [
    UsersModule,
    BuildingsModule,
    RequestsModule,
    AnnouncementsModule,
    ExpensesModule,
  ],
  controllers: [DemoController],
  providers: [DemoSeedService],
  exports: [DemoSeedService],
})
export class DemoModule {}
