import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createDbTestApp, resetDatabase } from './db-test-app';
import { buildScenario } from './fixtures';
import { AnnouncementsService } from '../src/modules/announcements/announcements.service';
import { RequestsService } from '../src/modules/requests/requests.service';
import { VisitRemindersService } from '../src/modules/requests/visit-reminders.service';
import { BuildingsService } from '../src/modules/buildings/buildings.service';
import { Notification } from '../src/modules/notifications/entities/notification.entity';
import { AnnouncementType } from '../src/common/enums';

// pg-boss is stubbed under Jest (see test/pg-boss.stub.ts), so jobs are never
// run by a worker here. These specs call the job handlers directly, against a
// real database, the way a worker would.

const inDays = (days: number) => new Date(Date.now() + days * 24 * 3600 * 1000);

describe('Scheduled notifications (integration, real DB)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let announcements: AnnouncementsService;
  let requests: RequestsService;
  let reminders: VisitRemindersService;
  let buildings: BuildingsService;

  const notificationsFor = (referenceId: string) =>
    dataSource.getRepository(Notification).find({ where: { referenceId } });

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    announcements = app.get(AnnouncementsService);
    requests = app.get(RequestsService);
    reminders = app.get(VisitRemindersService);
    buildings = app.get(BuildingsService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  describe('announcements (KAN-63)', () => {
    it('a future-dated announcement stays hidden and silent until its job runs, then delivers exactly once', async () => {
      const { maintainer, tenant, building } = await buildScenario(dataSource);
      const created = await announcements.create(maintainer, {
        buildingId: building.id,
        title: 'Water off on Friday',
        message: 'The water will be off from 9 to 11.',
        type: AnnouncementType.MAINTENANCE,
        scheduledDate: inDays(30).toISOString(),
      });

      expect(created.publishedAt).toBeNull();
      const feedBefore = await announcements.findForTenant(tenant.id);
      expect(feedBefore.data).toHaveLength(0);
      await expect(
        announcements.findById(created.id, tenant),
      ).rejects.toMatchObject({
        status: 404,
      });
      expect(await notificationsFor(created.id)).toHaveLength(0);

      await announcements.publish(created.id);

      const feedAfter = await announcements.findForTenant(tenant.id);
      expect(feedAfter.data.map((a) => a.id)).toEqual([created.id]);
      expect(await notificationsFor(created.id)).toHaveLength(1);

      // A retried job must not notify again.
      await announcements.publish(created.id);
      expect(await notificationsFor(created.id)).toHaveLength(1);
    });

    it('a tenant who moves out before the scheduled time is never notified and never sees it', async () => {
      const { maintainer, tenant, building, unit } =
        await buildScenario(dataSource);
      const created = await announcements.create(maintainer, {
        buildingId: building.id,
        title: 'New door code',
        message: 'The entrance code changes to 4821.',
        type: AnnouncementType.GENERAL,
        scheduledDate: inDays(30).toISOString(),
      });

      await buildings.removeTenant(
        building.id,
        unit.id,
        tenant.id,
        maintainer.id,
      );
      await announcements.publish(created.id);

      expect(await notificationsFor(created.id)).toHaveLength(0);
      const feed = await announcements.findForTenant(tenant.id);
      expect(feed.data).toHaveLength(0);
      await expect(
        announcements.findById(created.id, tenant),
      ).rejects.toMatchObject({ status: 404 });
    });

    it('an announcement without a date is visible to tenants immediately', async () => {
      const { maintainer, tenant, building } = await buildScenario(dataSource);
      const created = await announcements.create(maintainer, {
        buildingId: building.id,
        title: 'Lift inspection',
        message: 'The lift is being inspected today.',
        type: AnnouncementType.GENERAL,
      });

      expect(created.publishedAt).toBeInstanceOf(Date);
      const feed = await announcements.findForTenant(tenant.id);
      expect(feed.data.map((a) => a.id)).toEqual([created.id]);
    });
  });

  describe('visit reminders (KAN-93)', () => {
    async function acceptVisit(
      scenario: Awaited<ReturnType<typeof buildScenario>>,
      visitAt: Date,
    ) {
      const proposal = await requests.createScheduleProposal(
        scenario.request.id,
        scenario.maintainer,
        { proposedDate: visitAt.toISOString() },
      );
      await requests.acceptSchedule(
        scenario.request.id,
        proposal.id,
        scenario.tenant,
      );
    }

    it('reminds the tenant for the current visit and drops a reminder for a superseded one', async () => {
      const scenario = await buildScenario(dataSource);
      const firstVisit = inDays(7);
      await acceptVisit(scenario, firstVisit);
      const secondVisit = inDays(9);
      await acceptVisit(scenario, secondVisit);

      await reminders.remind({
        requestId: scenario.request.id,
        visitAt: firstVisit.toISOString(),
        kind: '24h',
      });
      expect(await notificationsFor(scenario.request.id)).not.toContainEqual(
        expect.objectContaining({ title: 'Maintenance visit tomorrow' }),
      );

      await reminders.remind({
        requestId: scenario.request.id,
        visitAt: secondVisit.toISOString(),
        kind: '24h',
      });
      expect(await notificationsFor(scenario.request.id)).toContainEqual(
        expect.objectContaining({
          title: 'Maintenance visit tomorrow',
          userId: scenario.tenant.id,
        }),
      );
    });
  });
});
