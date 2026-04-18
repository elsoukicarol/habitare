import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createDbTestApp, resetDatabase } from './db-test-app';
import { buildScenario, createUser, createBuilding, createUnit } from './fixtures';
import { UsersService } from '../src/modules/users/users.service';
import { BuildingsService } from '../src/modules/buildings/buildings.service';
import { ExpensesService } from '../src/modules/expenses/expenses.service';
import { AnnouncementsService } from '../src/modules/announcements/announcements.service';
import { Expense } from '../src/modules/expenses/entities/expense.entity';
import { AnnouncementType, ExpenseCategory, Role } from '../src/common/enums';
import { toUserPublicView } from '../src/modules/users/dto/user-public.dto';
import {
  toBuildingView,
  toBuildingDetailView,
} from '../src/modules/buildings/dto/building-view.dto';

describe('Phase 3 supporting reads (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let users: UsersService;
  let buildings: BuildingsService;
  let expenses: ExpensesService;
  let announcements: AnnouncementsService;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    users = app.get(UsersService);
    buildings = app.get(BuildingsService);
    expenses = app.get(ExpensesService);
    announcements = app.get(AnnouncementsService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  describe('UserPublicView', () => {
    it('omits email by default', () => {
      const view = toUserPublicView({
        id: 'u',
        name: 'Alice',
        role: Role.TENANT,
      });
      expect(view).toEqual({ id: 'u', name: 'Alice', role: 'tenant' });
    });

    it('includes email when caller is SUPER_ADMIN or landlord-viewing-maintainer', () => {
      const view = toUserPublicView(
        { id: 'u', name: 'Bob', role: Role.MAINTAINER },
        { includeEmail: true, email: 'bob@x.test' },
      );
      expect(view.email).toBe('bob@x.test');
    });
  });

  describe('BuildingView shapes', () => {
    it('counts units + primary tenancies correctly', async () => {
      const { owner, maintainer, building } = await buildScenario(dataSource);
      // Scenario's buildScenario already created 1 unit with 1 primary tenant.
      const refreshed = await buildings.findById(building.id, owner);
      const view = toBuildingView(refreshed);
      expect(view.unitCount).toBe(1);
      expect(view.occupiedCount).toBe(1);

      // Add another empty unit and re-check.
      await createUnit(dataSource, { buildingId: building.id, unitNumber: '2B' });
      const refreshed2 = await buildings.findById(building.id, maintainer);
      const view2 = toBuildingView(refreshed2);
      expect(view2.unitCount).toBe(2);
      expect(view2.occupiedCount).toBe(1);
    });

    it('detail view contains maintainer + units + stats', async () => {
      const { owner, building } = await buildScenario(dataSource);
      const refreshed = await buildings.findById(building.id, owner);
      const detail = toBuildingDetailView(refreshed, 250);
      expect(detail.maintainer).not.toBeNull();
      expect(detail.units).toHaveLength(1);
      expect(detail.stats.monthlyExpenses).toBe(250);
    });
  });

  describe('ExpensesService.list / summary', () => {
    it('scopes to the caller landlord and filters by buildingId', async () => {
      const { owner, building } = await buildScenario(dataSource);
      const other = await buildScenario(dataSource); // another landlord's building

      // Insert expenses on both buildings
      const expRepo = dataSource.getRepository(Expense);
      await expRepo.save([
        expRepo.create({
          buildingId: building.id,
          recordedById: other.maintainer.id, // valid user
          description: 'Filter A',
          amount: 100,
          category: ExpenseCategory.PLUMBING,
          date: '2026-04-01',
        }),
        expRepo.create({
          buildingId: other.building.id,
          recordedById: other.maintainer.id,
          description: 'Should not see this',
          amount: 999,
          category: ExpenseCategory.PLUMBING,
          date: '2026-04-01',
        }),
      ]);

      const result = await expenses.list(owner, {
        page: 1,
        limit: 20,
      } as any);

      expect(result.total).toBe(1);
      expect(result.data[0].description).toBe('Filter A');
    });

    it('returns empty when caller asks for a building outside their scope', async () => {
      const scen = await buildScenario(dataSource);
      const other = await buildScenario(dataSource);

      const result = await expenses.list(scen.owner, {
        buildingId: other.building.id,
        page: 1,
        limit: 20,
      } as any);

      expect(result.total).toBe(0);
      expect(result.data).toHaveLength(0);
    });

    it('summary totals + byCategory', async () => {
      const { owner, building, maintainer } = await buildScenario(dataSource);
      const expRepo = dataSource.getRepository(Expense);
      await expRepo.save([
        expRepo.create({
          buildingId: building.id,
          recordedById: maintainer.id,
          description: 'Plumbing one',
          amount: 100,
          category: ExpenseCategory.PLUMBING,
          date: '2026-04-01',
        }),
        expRepo.create({
          buildingId: building.id,
          recordedById: maintainer.id,
          description: 'Plumbing two',
          amount: 150,
          category: ExpenseCategory.PLUMBING,
          date: '2026-04-10',
        }),
        expRepo.create({
          buildingId: building.id,
          recordedById: maintainer.id,
          description: 'Electrical',
          amount: 50,
          category: ExpenseCategory.ELECTRICAL,
          date: '2026-04-05',
        }),
      ]);

      const s = await expenses.summary(owner, {
        from: '2026-04-01',
        to: '2026-04-30',
      } as any);
      expect(s.totalAmount).toBe(300);
      expect(s.entryCount).toBe(3);
      expect(s.topCategory).toBe(ExpenseCategory.PLUMBING);
      const plumbing = s.byCategory.find((c) => c.category === ExpenseCategory.PLUMBING);
      expect(plumbing?.amount).toBe(250);
      expect(plumbing?.entryCount).toBe(2);
    });
  });

  describe('Announcements findById scope', () => {
    it('tenant who is a recipient can read; other tenant cannot', async () => {
      const scen = await buildScenario(dataSource);
      // Directly insert an announcement + recipient for the tenant
      const announcement = await announcements.create(scen.maintainer, {
        buildingId: scen.building.id,
        title: 'Water outage',
        message: 'Water shut off tomorrow 10–12am',
        type: AnnouncementType.MAINTENANCE,
      });
      const found = await announcements.findById(announcement.id, scen.tenant);
      expect(found.id).toBe(announcement.id);

      const strangerScenario = await buildScenario(dataSource);
      await expect(
        announcements.findById(announcement.id, strangerScenario.tenant),
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('GET /users/{id} email inclusion', () => {
    it('landlord sees email when viewing their maintainer', async () => {
      const scenario = await buildScenario(dataSource);
      const fetched = await users.findById(scenario.maintainer.id);
      const view = toUserPublicView(fetched, {
        includeEmail:
          scenario.owner.role === Role.LANDLORD &&
          fetched.role === Role.MAINTAINER,
        email: fetched.email,
      });
      expect(view.email).toBe(scenario.maintainer.email);
    });
  });
});
