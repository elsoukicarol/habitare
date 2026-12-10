import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import { createDbTestApp, resetDatabase } from './db-test-app';
import {
  buildScenario,
  createRequest,
  createUnit,
  createUser,
} from './fixtures';
import { RequestsService } from '../src/modules/requests/requests.service';
import { ExpensesService } from '../src/modules/expenses/expenses.service';
import { AnnouncementsService } from '../src/modules/announcements/announcements.service';
import { Expense } from '../src/modules/expenses/entities/expense.entity';
import { MaintenanceRequest } from '../src/modules/requests/entities/maintenance-request.entity';
import { ScheduleProposal } from '../src/modules/requests/entities/schedule-proposal.entity';
import {
  AnnouncementType,
  ExpenseCategory,
  Role,
} from '../src/common/enums';

describe('Phase 8 cross-cutting acceptance checks', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let requests: RequestsService;
  let expenses: ExpensesService;
  let announcements: AnnouncementsService;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    requests = app.get(RequestsService);
    expenses = app.get(ExpensesService);
    announcements = app.get(AnnouncementsService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  describe('Tenancy isolation across resources', () => {
    it('user on scenario A cannot read requests, expenses, announcements from scenario B', async () => {
      const a = await buildScenario(dataSource);
      const b = await buildScenario(dataSource);

      // Request in scenario B, accessed by a tenant from scenario A → 404
      const requestB = await createRequest(dataSource, {
        unitId: b.unit.id,
        tenantId: b.tenant.id,
      });
      await expect(
        requests.findById(requestB.id, a.tenant),
      ).rejects.toMatchObject({ status: 404 });
      await expect(
        requests.findById(requestB.id, a.maintainer),
      ).rejects.toMatchObject({ status: 404 });

      // Expense in scenario B, read by a maintainer from scenario A → 404
      const expenseRepo = dataSource.getRepository(Expense);
      const expenseB = await expenseRepo.save(
        expenseRepo.create({
          buildingId: b.building.id,
          recordedById: b.maintainer.id,
          description: 'Private expense',
          amount: 99,
          category: ExpenseCategory.PLUMBING,
          date: '2026-04-12',
        }),
      );
      await expect(
        expenses.findById(expenseB.id, a.maintainer),
      ).rejects.toMatchObject({ status: 404 });

      // Announcement in scenario B, read by tenant from scenario A → 404
      const annB = await announcements.create(b.maintainer, {
        buildingId: b.building.id,
        title: 'Private notice',
        message: 'For b tenants only',
        type: AnnouncementType.MAINTENANCE,
      });
      await expect(
        announcements.findById(annB.id, a.tenant),
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('Role-guard coverage (static scan)', () => {
    it('every controller handler has either @Roles or is explicitly public', () => {
      const controllersDir = path.join(__dirname, '..', 'src');
      const files = walk(controllersDir).filter((f) =>
        f.endsWith('.controller.ts'),
      );

      // Names of handler methods that are acceptably public (no @Roles).
      const knownPublic = new Set([
        'AuthController.login',
        'AuthController.refresh',
        'AuthController.seedSuperAdmin',
        'AuthController.forgotPassword',
        'AuthController.resetPassword',
        'AuthController.validateInvite',
        'AuthController.register',
        'AuthController.logout',
        'AuthController.me',
        'AuthController.updateMe',
        'InvitationsPublicController.getByToken',
        'InvitationsPublicController.accept',
        'AdminController.bootstrap',
        'HealthController.check',
        // Guarded by a shared-secret header, and 404s outside DEMO_MODE.
        'DemoController.reset',
        // NotificationsController scopes per-user via @CurrentUser — any
        // authenticated role is allowed to see their own notifications.
        'NotificationsController.findAll',
        'NotificationsController.markAllRead',
        'NotificationsController.markAsRead',
        // Devices: any authenticated user can manage their own device token.
        'DevicesController.register',
        'DevicesController.unregister',
      ]);

      const offenders: string[] = [];
      for (const file of files) {
        const src = fs.readFileSync(file, 'utf8');
        const className = file.split('/').pop()!.replace('.controller.ts', '');
        const controllerName =
          className.replace(/-(\w)/g, (_, c) => c.toUpperCase()).replace(
            /^(\w)/,
            (_, c) => c.toUpperCase(),
          ) + 'Controller';

        // Naive parse: find each `@Get|Post|Put|Patch|Delete(...)` and walk
        // backward to see if there's an `@Roles(` within the same decorator
        // block (10 lines up).
        const lines = src.split('\n');
        for (let i = 0; i < lines.length; i++) {
          const methodDecorator = lines[i].match(
            /^\s*@(Get|Post|Put|Patch|Delete)\(/,
          );
          if (!methodDecorator) continue;

          // Find the handler name on a nearby line.
          let handlerName: string | null = null;
          for (let j = i + 1; j < Math.min(i + 15, lines.length); j++) {
            const m = lines[j].match(/^\s*(?:async\s+)?(\w+)\s*\(/);
            if (m && !m[1].match(/^(Get|Post|Put|Patch|Delete|Body|Param|Query|Roles|Controller)$/)) {
              handlerName = m[1];
              break;
            }
          }
          if (!handlerName) continue;

          // Scan 15 lines around the method decorator for @Roles.
          const windowStart = Math.max(0, i - 15);
          const windowEnd = Math.min(lines.length, i + 3);
          const windowText = lines.slice(windowStart, windowEnd).join('\n');
          const hasRoles = /@Roles\(/.test(windowText);

          // Also accept class-level @Roles applied above the class declaration.
          const classRolesRegex = new RegExp(
            `@Roles\\([^)]*\\)\\s*\\n\\s*export\\s+class\\s+\\w+Controller`,
            's',
          );
          const classHasRoles = classRolesRegex.test(src);

          if (hasRoles || classHasRoles) continue;
          const key = `${controllerName}.${handlerName}`;
          if (knownPublic.has(key)) continue;
          offenders.push(key);
        }
      }

      if (offenders.length > 0) {
        throw new Error(
          `Handlers missing @Roles and not listed as public:\n  ${offenders.join('\n  ')}`,
        );
      }
    });
  });

  describe('Timezone round-trip', () => {
    it('scheduledDate written via acceptSchedule comes back identical in ISO UTC', async () => {
      const { maintainer, tenant, request } = await buildScenario(dataSource);
      // A fixed literal expires: createScheduleProposal rejects past dates.
      // Next year, 14:30 UTC, whole minutes so the round-trip is exact.
      const proposedISO = new Date(
        Date.UTC(new Date().getUTCFullYear() + 1, 5, 15, 14, 30),
      ).toISOString();

      const proposal = await requests.createScheduleProposal(
        request.id,
        maintainer,
        { proposedDate: proposedISO },
      );
      await requests.acceptSchedule(request.id, proposal.id, tenant);

      const refreshed = await dataSource
        .getRepository(MaintenanceRequest)
        .findOneOrFail({ where: { id: request.id } });
      expect(refreshed.scheduledDate?.toISOString()).toBe(proposedISO);

      const refreshedProposal = await dataSource
        .getRepository(ScheduleProposal)
        .findOneOrFail({ where: { id: proposal.id } });
      expect(refreshedProposal.proposedDate.toISOString()).toBe(proposedISO);
    });

    it('date-only field (expense.date) survives as ISO YYYY-MM-DD', async () => {
      const { building, maintainer } = await buildScenario(dataSource);
      const repo = dataSource.getRepository(Expense);
      const saved = await repo.save(
        repo.create({
          buildingId: building.id,
          recordedById: maintainer.id,
          description: 'Date field test',
          amount: 100,
          category: ExpenseCategory.PLUMBING,
          date: '2026-04-12',
        }),
      );
      const refreshed = await expenses.findById(saved.id, maintainer);
      expect(refreshed.date).toBe('2026-04-12');
    });
  });
});

// Tiny FS walker so the coverage check doesn't need an extra dep.
function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walk(full));
    } else {
      out.push(full);
    }
  }
  return out;
}
