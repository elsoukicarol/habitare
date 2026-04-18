import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createDbTestApp, resetDatabase } from './db-test-app';
import { buildScenario } from './fixtures';
import { ExpensesService } from '../src/modules/expenses/expenses.service';
import { Expense } from '../src/modules/expenses/entities/expense.entity';
import { ExpenseFlag } from '../src/modules/expenses/entities/expense-flag.entity';
import { ExpenseCategory } from '../src/common/enums';

describe('Expense flag (integration, real DB)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let expenses: ExpensesService;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    expenses = app.get(ExpensesService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  async function createExpenseForBuilding(buildingId: string, recordedById: string) {
    const repo = dataSource.getRepository(Expense);
    return repo.save(
      repo.create({
        buildingId,
        recordedById,
        description: 'Fixing the leak',
        amount: 120,
        category: ExpenseCategory.PLUMBING,
        date: '2026-04-10',
      }),
    );
  }

  it('landlord flags an expense on their building; writes a row in expense_flags', async () => {
    const scen = await buildScenario(dataSource);
    const expense = await createExpenseForBuilding(scen.building.id, scen.maintainer.id);

    await expenses.flag(expense.id, scen.owner, {
      reason: 'Amount looks inflated',
      notes: 'Other quotes came in at half the price',
    });

    const flags = await dataSource
      .getRepository(ExpenseFlag)
      .find({ where: { expenseId: expense.id } });
    expect(flags).toHaveLength(1);
    expect(flags[0].flaggedById).toBe(scen.owner.id);
    expect(flags[0].reason).toBe('Amount looks inflated');
    expect(flags[0].resolvedAt).toBeNull();
  });

  it('maintainer cannot flag — 403', async () => {
    const scen = await buildScenario(dataSource);
    const expense = await createExpenseForBuilding(scen.building.id, scen.maintainer.id);

    await expect(
      expenses.flag(expense.id, scen.maintainer, {
        reason: 'I would like to flag my own expense',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('landlord on a different building cannot flag — tenancy rejects with 404', async () => {
    const scen = await buildScenario(dataSource);
    const other = await buildScenario(dataSource);
    const expense = await createExpenseForBuilding(scen.building.id, scen.maintainer.id);

    // other.owner is a landlord but doesn't own scen.building
    await expect(
      expenses.flag(expense.id, other.owner, {
        reason: 'Not my building, should not be able to flag',
      }),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('multiple flags on the same expense all record', async () => {
    const scen = await buildScenario(dataSource);
    const expense = await createExpenseForBuilding(scen.building.id, scen.maintainer.id);

    await expenses.flag(expense.id, scen.owner, { reason: 'First flag' });
    await expenses.flag(expense.id, scen.owner, { reason: 'Second flag' });

    const flags = await dataSource
      .getRepository(ExpenseFlag)
      .find({ where: { expenseId: expense.id } });
    expect(flags).toHaveLength(2);
  });
});
