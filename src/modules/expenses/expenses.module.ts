import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ExpensesService } from './expenses.service';
import { ExpensesController } from './expenses.controller';
import { Expense } from './entities/expense.entity';
import { ExpenseFlag } from './entities/expense-flag.entity';
import { BuildingsModule } from '../buildings/buildings.module';
import { S3Module } from '../../common/services/s3.module';

@Module({
  imports: [TypeOrmModule.forFeature([Expense, ExpenseFlag]), BuildingsModule, S3Module],
  controllers: [ExpensesController],
  providers: [ExpensesService],
  exports: [ExpensesService],
})
export class ExpensesModule {}
