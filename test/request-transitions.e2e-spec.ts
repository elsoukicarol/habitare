import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createDbTestApp, resetDatabase } from './db-test-app';
import { buildScenario } from './fixtures';
import { RequestsService } from '../src/modules/requests/requests.service';
import { MaintenanceRequest } from '../src/modules/requests/entities/maintenance-request.entity';
import { ResolutionSignoff } from '../src/modules/requests/entities/resolution-signoff.entity';
import { ScheduleProposal } from '../src/modules/requests/entities/schedule-proposal.entity';
import {
  RequestTimelineEvent,
  RequestTimelineEventType,
} from '../src/modules/requests/entities/request-timeline-event.entity';
import { RequestStatus } from '../src/common/enums';

describe('Request state transitions (integration, real DB)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let requests: RequestsService;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    requests = app.get(RequestsService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  describe('acknowledge', () => {
    it('transitions OPEN → ACKNOWLEDGED and logs a timeline event', async () => {
      const { maintainer, request } = await buildScenario(dataSource);
      const result = await requests.acknowledge(request.id, maintainer);
      expect(result.status).toBe(RequestStatus.ACKNOWLEDGED);

      // Fixture inserts the request directly (bypassing the service), so
      // SUBMITTED isn't present here — only ACKNOWLEDGED from the service
      // call we just made.
      const events = await dataSource
        .getRepository(RequestTimelineEvent)
        .find({ where: { requestId: request.id }, order: { occurredAt: 'ASC' } });
      expect(events.map((e) => e.type)).toContain(
        RequestTimelineEventType.ACKNOWLEDGED,
      );
    });

    it('rejects re-acknowledging an already-ACKNOWLEDGED request with 409', async () => {
      const { maintainer, request } = await buildScenario(dataSource);
      await requests.acknowledge(request.id, maintainer);
      await expect(
        requests.acknowledge(request.id, maintainer),
      ).rejects.toMatchObject({ status: 409 });
    });
  });

  describe('dispute', () => {
    it('transitions RESOLVED → DISPUTED and stores the reason in the timeline', async () => {
      const { tenant, request } = await buildScenario(dataSource);
      // Short-circuit to RESOLVED directly at the DB layer for the test.
      await dataSource
        .getRepository(MaintenanceRequest)
        .update(request.id, { status: RequestStatus.RESOLVED });

      const result = await requests.dispute(request.id, tenant, {
        reason: 'The leak is still dripping under the sink',
        notes: 'Tried turning the valve, still dripping.',
      });
      expect(result.status).toBe(RequestStatus.DISPUTED);

      const events = await dataSource
        .getRepository(RequestTimelineEvent)
        .find({ where: { requestId: request.id, type: RequestTimelineEventType.DISPUTED } });
      expect(events).toHaveLength(1);
      expect(events[0].note).toMatch(/leak is still dripping/);
    });

    it('rejects dispute on an OPEN request with 409', async () => {
      const { tenant, request } = await buildScenario(dataSource);
      await expect(
        requests.dispute(request.id, tenant, {
          reason: 'Not sure why disputing an open request',
        }),
      ).rejects.toMatchObject({ status: 409 });
    });

    it('rejects dispute by a non-tenant (even if maintainer) with 403', async () => {
      const { maintainer, request } = await buildScenario(dataSource);
      await dataSource
        .getRepository(MaintenanceRequest)
        .update(request.id, { status: RequestStatus.RESOLVED });

      await expect(
        requests.dispute(request.id, maintainer, {
          reason: 'Trying to dispute my own resolution',
        }),
      ).rejects.toMatchObject({ status: 403 });
    });
  });

  describe('closeWithoutResolving', () => {
    it('transitions any non-CLOSED status to CLOSED with a timeline event', async () => {
      const { maintainer, request } = await buildScenario(dataSource);
      const result = await requests.closeWithoutResolving(request.id, maintainer, {
        reason: 'Tenant withdrew the request',
      });
      expect(result.status).toBe(RequestStatus.CLOSED);

      const events = await dataSource
        .getRepository(RequestTimelineEvent)
        .find({
          where: {
            requestId: request.id,
            type: RequestTimelineEventType.CLOSED_WITHOUT_RESOLVING,
          },
        });
      expect(events).toHaveLength(1);
      expect(events[0].note).toMatch(/withdrew/);
    });

    it('rejects closing an already-CLOSED request with 409', async () => {
      const { maintainer, request } = await buildScenario(dataSource);
      await requests.closeWithoutResolving(request.id, maintainer, {
        reason: 'Initial close reason we are running',
      });
      await expect(
        requests.closeWithoutResolving(request.id, maintainer, {
          reason: 'Trying to close the closed thing',
        }),
      ).rejects.toMatchObject({ status: 409 });
    });
  });

  describe('schedule decline', () => {
    it('sets DECLINED + respondedAt + declineReason and logs timeline', async () => {
      const { maintainer, tenant, request } = await buildScenario(dataSource);
      const future = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

      const proposal = await requests.createScheduleProposal(
        request.id,
        maintainer,
        { proposedDate: future },
      );

      const declined = await requests.declineScheduleProposal(
        request.id,
        proposal.id,
        tenant,
        { reason: 'That day is not going to work for me' },
      );
      expect(declined.status).toBe('DECLINED');
      expect(declined.declineReason).toMatch(/not going to work/);
      expect(declined.respondedAt).toBeTruthy();

      const events = await dataSource
        .getRepository(RequestTimelineEvent)
        .find({
          where: {
            requestId: request.id,
            type: RequestTimelineEventType.SCHEDULE_DECLINED,
          },
        });
      expect(events).toHaveLength(1);
    });

    it('rejects declining your own proposal with 409', async () => {
      const { maintainer, request } = await buildScenario(dataSource);
      const future = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

      const proposal = await requests.createScheduleProposal(
        request.id,
        maintainer,
        { proposedDate: future },
      );

      await expect(
        requests.declineScheduleProposal(request.id, proposal.id, maintainer, {
          reason: 'Changed my mind',
        }),
      ).rejects.toMatchObject({ status: 409 });
    });
  });

  describe('unified schedule-proposal supersedes old PENDING', () => {
    it('counter-propose sets supersededByProposalId on the old row', async () => {
      const { maintainer, tenant, request } = await buildScenario(dataSource);
      const d1 = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
      const d2 = new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();

      const first = await requests.createScheduleProposal(request.id, maintainer, {
        proposedDate: d1,
      });
      const counter = await requests.createScheduleProposal(request.id, tenant, {
        proposedDate: d2,
      });

      const [refreshedFirst, refreshedCounter] = await Promise.all([
        dataSource
          .getRepository(ScheduleProposal)
          .findOne({ where: { id: first.id } }),
        dataSource
          .getRepository(ScheduleProposal)
          .findOne({ where: { id: counter.id } }),
      ]);

      expect(refreshedFirst?.status).toBe('COUNTER_PROPOSED');
      expect(refreshedFirst?.supersededByProposalId).toBe(counter.id);
      expect(refreshedFirst?.respondedAt).toBeTruthy();
      expect(refreshedCounter?.status).toBe('PENDING');
    });
  });

  describe('sign-off still closes the request', () => {
    it('sign-off after resolve transitions to CLOSED and writes SIGNED_OFF event', async () => {
      const { maintainer, tenant, request } = await buildScenario(dataSource);
      await dataSource
        .getRepository(MaintenanceRequest)
        .update(request.id, { status: RequestStatus.RESOLVED });
      await dataSource.getRepository(ResolutionSignoff).save({
        requestId: request.id,
        tenantId: tenant.id,
        maintainerId: maintainer.id,
        resolutionNotes: 'Fixed the leak; new gasket installed, water stopped.',
      });

      await requests.signResolution(request.id, tenant);

      const req = await dataSource
        .getRepository(MaintenanceRequest)
        .findOneOrFail({ where: { id: request.id } });
      expect(req.status).toBe(RequestStatus.CLOSED);

      const events = await dataSource
        .getRepository(RequestTimelineEvent)
        .find({
          where: {
            requestId: request.id,
            type: RequestTimelineEventType.SIGNED_OFF,
          },
        });
      expect(events).toHaveLength(1);
    });
  });
});
