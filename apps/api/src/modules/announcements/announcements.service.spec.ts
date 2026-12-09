import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { AnnouncementsService } from './announcements.service';
import { Announcement } from './entities/announcement.entity';
import { AnnouncementRecipient } from './entities/announcement-recipient.entity';
import { BuildingsService } from '../buildings/buildings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { JobsService, QUEUES } from '../../common/jobs/jobs.service';
import { AnnouncementType } from '../../common/enums';
import { User } from '../users/entities/user.entity';

describe('AnnouncementsService', () => {
  let service: AnnouncementsService;
  const announcements = { findOne: jest.fn(), update: jest.fn() };
  const recipients = { find: jest.fn(), update: jest.fn(), delete: jest.fn() };
  const buildings = { findById: jest.fn(), findTenantsByBuilding: jest.fn() };
  const notifications = { notifyAnnouncement: jest.fn() };
  const jobs = { enqueue: jest.fn(), work: jest.fn() };

  // create() runs in a transaction; hand its callback a manager whose
  // repositories echo what they are given.
  const txRepo = {
    create: (x: object) => x,
    save: (x: object) =>
      Promise.resolve(Array.isArray(x) ? x : { ...x, id: 'a-1' }),
  };
  const dataSource = {
    transaction: (cb: (manager: unknown) => unknown) =>
      cb({ getRepository: () => txRepo }),
  };

  const residents = (...tenantIds: string[]) =>
    buildings.findTenantsByBuilding.mockResolvedValue(
      tenantIds.map((tenantId) => ({ tenantId, unitId: `u-${tenantId}` })),
    );

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        AnnouncementsService,
        { provide: getRepositoryToken(Announcement), useValue: announcements },
        {
          provide: getRepositoryToken(AnnouncementRecipient),
          useValue: recipients,
        },
        { provide: BuildingsService, useValue: buildings },
        { provide: NotificationsService, useValue: notifications },
        { provide: JobsService, useValue: jobs },
        { provide: getDataSourceToken(), useValue: dataSource },
      ],
    }).compile();
    service = module.get(AnnouncementsService);
  });

  describe('create', () => {
    const maintainer = { id: 'm-1' } as User;
    const dto = {
      buildingId: 'b-1',
      title: 'Water off',
      message: 'From 9 to 11',
      type: AnnouncementType.MAINTENANCE,
    };

    beforeEach(() => {
      buildings.findById.mockResolvedValue({ id: 'b-1', maintainerId: 'm-1' });
      residents('t-1');
    });

    it('holds a future-dated announcement back until its scheduled time', async () => {
      const scheduledDate = new Date(Date.now() + 7 * 24 * 3600 * 1000);
      const created = await service.create(maintainer, {
        ...dto,
        scheduledDate: scheduledDate.toISOString(),
      });

      expect(created.publishedAt).toBeNull();
      expect(jobs.enqueue).toHaveBeenCalledWith(
        expect.anything(),
        QUEUES.ANNOUNCEMENT_PUBLISH,
        { announcementId: 'a-1' },
        expect.objectContaining({ startAfter: scheduledDate }),
      );
    });

    it('publishes an undated announcement straight away', async () => {
      const created = await service.create(maintainer, dto);

      expect(created.publishedAt).toBeInstanceOf(Date);
      expect(jobs.enqueue).toHaveBeenCalledWith(
        expect.anything(),
        QUEUES.ANNOUNCEMENT_PUBLISH,
        { announcementId: 'a-1' },
        expect.objectContaining({ startAfter: undefined }),
      );
    });
  });

  describe('publish', () => {
    const announcement = (publishedAt: Date | null) => ({
      id: 'a-1',
      buildingId: 'b-1',
      title: 'Water off',
      publishedAt,
    });

    it('publishes a due announcement and notifies its recipients', async () => {
      announcements.findOne.mockResolvedValue(announcement(null));
      recipients.find.mockResolvedValue([
        { tenantId: 't-1' },
        { tenantId: 't-2' },
      ]);
      residents('t-1', 't-2');

      await service.publish('a-1');

      expect(announcements.update).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'a-1' }),
        { publishedAt: expect.any(Date) as Date },
      );
      expect(notifications.notifyAnnouncement).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'a-1' }),
        ['t-1', 't-2'],
      );
      expect(recipients.update).toHaveBeenCalledWith(
        expect.objectContaining({ announcementId: 'a-1' }),
        { notifiedAt: expect.any(Date) as Date },
      );
    });

    it('drops recipients who left the building after it was scheduled', async () => {
      announcements.findOne.mockResolvedValue(announcement(null));
      recipients.find.mockResolvedValue([
        { tenantId: 't-1' },
        { tenantId: 't-gone' },
      ]);
      residents('t-1');

      await service.publish('a-1');

      expect(recipients.delete).toHaveBeenCalledWith(
        expect.objectContaining({ announcementId: 'a-1' }),
      );
      expect(notifications.notifyAnnouncement).toHaveBeenCalledWith(
        expect.anything(),
        ['t-1'],
      );
    });

    it('notifies no one when every recipient has left', async () => {
      announcements.findOne.mockResolvedValue(announcement(null));
      recipients.find.mockResolvedValue([{ tenantId: 't-gone' }]);
      residents();

      await service.publish('a-1');

      expect(notifications.notifyAnnouncement).not.toHaveBeenCalled();
    });

    it('on retry, notifies only recipients not yet reached', async () => {
      announcements.findOne.mockResolvedValue(announcement(new Date()));
      recipients.find.mockResolvedValue([{ tenantId: 't-2' }]);
      residents('t-1', 't-2');

      await service.publish('a-1');

      expect(announcements.update).not.toHaveBeenCalled();
      expect(notifications.notifyAnnouncement).toHaveBeenCalledWith(
        expect.anything(),
        ['t-2'],
      );
    });

    it('does nothing once every recipient is notified', async () => {
      announcements.findOne.mockResolvedValue(announcement(new Date()));
      recipients.find.mockResolvedValue([]);

      await service.publish('a-1');

      expect(notifications.notifyAnnouncement).not.toHaveBeenCalled();
    });

    it('leaves recipients unmarked when notifying fails, so the retry reaches them', async () => {
      announcements.findOne.mockResolvedValue(announcement(null));
      recipients.find.mockResolvedValue([{ tenantId: 't-1' }]);
      residents('t-1');
      notifications.notifyAnnouncement.mockRejectedValue(new Error('db down'));

      await expect(service.publish('a-1')).rejects.toThrow('db down');
      expect(recipients.update).not.toHaveBeenCalled();
    });

    it('ignores an announcement deleted before its time', async () => {
      announcements.findOne.mockResolvedValue(null);

      await service.publish('a-1');

      expect(notifications.notifyAnnouncement).not.toHaveBeenCalled();
    });
  });
});
