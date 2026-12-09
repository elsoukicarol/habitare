import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createDbTestApp, resetDatabase } from './db-test-app';
import { buildScenario } from './fixtures';
import { RequestsService } from '../src/modules/requests/requests.service';
import { ScheduleProposal } from '../src/modules/requests/entities/schedule-proposal.entity';
import { Notification } from '../src/modules/notifications/entities/notification.entity';
import {
  RequestStatus,
  ScheduleStatus,
} from '../src/common/enums';

const oneWeekFromNow = () => new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
const twoWeeksFromNow = () => new Date(Date.now() + 14 * 24 * 3600 * 1000).toISOString();

/**
 * Schedule events are emitted fire-and-forget (safeEmit), so the notification
 * row lands shortly after the service call returns. Poll for it.
 */
async function waitForNotification(
  ds: DataSource,
  userId: string,
  title: string,
): Promise<Notification | null> {
  const repo = ds.getRepository(Notification);
  for (let i = 0; i < 40; i++) {
    const found = await repo.findOne({ where: { userId, title } });
    if (found) return found;
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}

describe('Schedule proposal flow (integration, real DB)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let requestsService: RequestsService;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    requestsService = app.get(RequestsService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  it('maintainer proposes → tenant accepts → request moves to IN_PROGRESS with scheduledDate set', async () => {
    const { maintainer, tenant, request } = await buildScenario(dataSource);

    const proposal = await requestsService.createScheduleProposal(request.id, maintainer, {
      proposedDate: oneWeekFromNow(),
      notes: 'Tuesday morning?',
    });
    expect(proposal.status).toBe(ScheduleStatus.PENDING);
    expect(proposal.proposedById).toBe(maintainer.id);

    const accepted = await requestsService.acceptSchedule(request.id, proposal.id, tenant);
    expect(accepted.status).toBe(ScheduleStatus.ACCEPTED);

    const after = await dataSource
      .getRepository('maintenance_requests')
      .findOne({ where: { id: request.id } });
    expect(after?.status).toBe(RequestStatus.IN_PROGRESS);
    expect(after?.scheduledDate).toBeTruthy();
  });

  it('tenant counter-proposes → original marked COUNTER_PROPOSED, new proposal is PENDING, only one PENDING at a time', async () => {
    const { maintainer, tenant, request } = await buildScenario(dataSource);

    const first = await requestsService.createScheduleProposal(request.id, maintainer, {
      proposedDate: oneWeekFromNow(),
    });

    const counter = await requestsService.createScheduleProposal(
      request.id,
      tenant,
      { proposedDate: twoWeeksFromNow() },
    );

    const proposals = await dataSource
      .getRepository(ScheduleProposal)
      .find({ where: { requestId: request.id } });

    expect(proposals).toHaveLength(2);
    expect(proposals.find((p) => p.id === first.id)?.status).toBe(
      ScheduleStatus.COUNTER_PROPOSED,
    );
    expect(proposals.find((p) => p.id === counter.id)?.status).toBe(
      ScheduleStatus.PENDING,
    );

    const pendingCount = proposals.filter((p) => p.status === ScheduleStatus.PENDING).length;
    expect(pendingCount).toBe(1);
  });

  it('rejects accepting your own proposal', async () => {
    const { maintainer, request } = await buildScenario(dataSource);

    const proposal = await requestsService.createScheduleProposal(request.id, maintainer, {
      proposedDate: oneWeekFromNow(),
    });

    await expect(
      requestsService.acceptSchedule(request.id, proposal.id, maintainer),
    ).rejects.toThrow(/cannot accept your own proposal/i);
  });

  it('rejects a second proposal by the same party while theirs is still pending', async () => {
    const { maintainer, request } = await buildScenario(dataSource);

    await requestsService.createScheduleProposal(request.id, maintainer, {
      proposedDate: oneWeekFromNow(),
    });

    await expect(
      requestsService.createScheduleProposal(request.id, maintainer, {
        proposedDate: twoWeeksFromNow(),
      }),
    ).rejects.toThrow(/pending proposal/i);
  });

  it('rejects a proposal with a past date', async () => {
    const { maintainer, request } = await buildScenario(dataSource);

    await expect(
      requestsService.createScheduleProposal(request.id, maintainer, {
        proposedDate: new Date(Date.now() - 3600_000).toISOString(),
      }),
    ).rejects.toThrow(/future/i);
  });

  it('rejects schedule actions from a user not on the request', async () => {
    const { request } = await buildScenario(dataSource);
    // Second scenario gives us an unrelated maintainer on a different building
    const other = await buildScenario(dataSource);

    await expect(
      requestsService.createScheduleProposal(request.id, other.maintainer, {
        proposedDate: oneWeekFromNow(),
      }),
    ).rejects.toThrow(/not authorized/i);
  });

  it('DB invariant: cannot have two PENDING proposals on the same request', async () => {
    const { maintainer, request } = await buildScenario(dataSource);

    await requestsService.createScheduleProposal(request.id, maintainer, {
      proposedDate: oneWeekFromNow(),
    });

    // Bypass the service and try to slip a second PENDING row in directly.
    // The partial unique index must reject it at the DB layer.
    await expect(
      dataSource.getRepository(ScheduleProposal).save(
        dataSource.getRepository(ScheduleProposal).create({
          requestId: request.id,
          proposedById: maintainer.id,
          proposedDate: twoWeeksFromNow(),
          status: ScheduleStatus.PENDING,
        }),
      ),
    ).rejects.toThrow();
  });
  it('tenant counter-proposal notifies the maintainer', async () => {
    const { maintainer, tenant, request } = await buildScenario(dataSource);

    await requestsService.createScheduleProposal(request.id, maintainer, {
      proposedDate: oneWeekFromNow(),
    });
    await requestsService.createScheduleProposal(request.id, tenant, {
      proposedDate: twoWeeksFromNow(),
      notes: 'Afternoons only',
    });

    const notification = await waitForNotification(
      dataSource,
      maintainer.id,
      'Schedule Counter-Proposal',
    );
    expect(notification).not.toBeNull();
    expect(notification!.referenceId).toBe(request.id);
    expect(notification!.body).toContain('Afternoons only');
  });
});
