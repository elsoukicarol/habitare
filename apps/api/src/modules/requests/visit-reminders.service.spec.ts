import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { EntityManager } from 'typeorm';
import { VisitRemindersService } from './visit-reminders.service';
import { MaintenanceRequest } from './entities/maintenance-request.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { JobsService, QUEUES } from '../../common/jobs/jobs.service';
import { RequestStatus } from '../../common/enums';

const HOUR = 60 * 60 * 1000;
const NOW = new Date('2026-10-15T09:00:00Z');
const manager = {} as EntityManager;

describe('VisitRemindersService', () => {
  let service: VisitRemindersService;
  const jobs = { enqueue: jest.fn(), work: jest.fn() };
  const repo = { findOne: jest.fn() };
  const notifications = { notifyVisitReminder: jest.fn() };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        VisitRemindersService,
        { provide: getRepositoryToken(MaintenanceRequest), useValue: repo },
        { provide: NotificationsService, useValue: notifications },
        { provide: JobsService, useValue: jobs },
      ],
    }).compile();
    service = module.get(VisitRemindersService);
  });

  describe('schedule', () => {
    it('enqueues reminders 24 hours and 5 minutes before the visit', async () => {
      const visitAt = new Date(NOW.getTime() + 48 * HOUR);
      await service.schedule(manager, 'req-1', visitAt, NOW);

      expect(jobs.enqueue).toHaveBeenCalledTimes(2);
      expect(jobs.enqueue).toHaveBeenCalledWith(
        manager,
        QUEUES.VISIT_REMINDER,
        { requestId: 'req-1', visitAt: visitAt.toISOString(), kind: '24h' },
        expect.objectContaining({
          startAfter: new Date(visitAt.getTime() - 24 * HOUR),
        }),
      );
      expect(jobs.enqueue).toHaveBeenCalledWith(
        manager,
        QUEUES.VISIT_REMINDER,
        { requestId: 'req-1', visitAt: visitAt.toISOString(), kind: '5m' },
        expect.objectContaining({
          startAfter: new Date(visitAt.getTime() - 5 * 60 * 1000),
        }),
      );
    });

    it('skips the day-before reminder for a visit less than 24 hours away', async () => {
      await service.schedule(
        manager,
        'req-1',
        new Date(NOW.getTime() + 3 * HOUR),
        NOW,
      );

      expect(jobs.enqueue).toHaveBeenCalledTimes(1);
      const [, , data] = jobs.enqueue.mock.calls[0] as unknown[];
      expect(data).toMatchObject({ kind: '5m' });
    });

    it('enqueues nothing for a visit under 5 minutes away', async () => {
      await service.schedule(
        manager,
        'req-1',
        new Date(NOW.getTime() + 2 * 60 * 1000),
        NOW,
      );

      expect(jobs.enqueue).not.toHaveBeenCalled();
    });
  });

  describe('remind', () => {
    const visitAt = '2026-10-20T10:00:00.000Z';
    const job = { requestId: 'req-1', visitAt, kind: '5m' as const };
    const request = (overrides: Partial<MaintenanceRequest> = {}) => ({
      id: 'req-1',
      title: 'Leaking tap',
      tenantId: 'tenant-1',
      status: RequestStatus.IN_PROGRESS,
      scheduledDate: new Date(visitAt),
      ...overrides,
    });

    it('notifies the tenant when the visit is still on', async () => {
      repo.findOne.mockResolvedValue(request());
      await service.remind(job, NOW);

      expect(notifications.notifyVisitReminder).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'req-1', tenantId: 'tenant-1' }),
        '5m',
      );
    });

    it('drops the reminder when the visit was rescheduled', async () => {
      repo.findOne.mockResolvedValue(
        request({ scheduledDate: new Date('2026-10-21T10:00:00.000Z') }),
      );
      await service.remind(job, NOW);

      expect(notifications.notifyVisitReminder).not.toHaveBeenCalled();
    });

    it.each([RequestStatus.RESOLVED, RequestStatus.CLOSED])(
      'drops the reminder when the request is %s',
      async (status) => {
        repo.findOne.mockResolvedValue(request({ status }));
        await service.remind(job, NOW);

        expect(notifications.notifyVisitReminder).not.toHaveBeenCalled();
      },
    );

    it('reminds for a return visit on a disputed request', async () => {
      repo.findOne.mockResolvedValue(
        request({ status: RequestStatus.DISPUTED }),
      );
      await service.remind(job, NOW);

      expect(notifications.notifyVisitReminder).toHaveBeenCalled();
    });

    it('drops a reminder that only runs after the visit time', async () => {
      repo.findOne.mockResolvedValue(request());
      await service.remind(job, new Date('2026-10-20T10:01:00.000Z'));

      expect(notifications.notifyVisitReminder).not.toHaveBeenCalled();
    });

    it('drops the reminder when the request no longer exists', async () => {
      repo.findOne.mockResolvedValue(null);
      await service.remind(job, NOW);

      expect(notifications.notifyVisitReminder).not.toHaveBeenCalled();
    });
  });
});
