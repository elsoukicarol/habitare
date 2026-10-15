import { Test } from '@nestjs/testing';
import { getDataSourceToken, getRepositoryToken } from '@nestjs/typeorm';
import { AnnouncementsService } from './announcements.service';
import { Announcement } from './entities/announcement.entity';
import { AnnouncementRecipient } from './entities/announcement-recipient.entity';
import { BuildingsService } from '../buildings/buildings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { JobsService } from '../../common/jobs/jobs.service';

describe('AnnouncementsService.publish', () => {
  let service: AnnouncementsService;
  const announcements = { findOne: jest.fn(), update: jest.fn() };
  const recipients = { find: jest.fn(), update: jest.fn() };
  const notifications = { notifyAnnouncement: jest.fn() };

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
        { provide: BuildingsService, useValue: {} },
        { provide: NotificationsService, useValue: notifications },
        {
          provide: JobsService,
          useValue: { enqueue: jest.fn(), work: jest.fn() },
        },
        { provide: getDataSourceToken(), useValue: {} },
      ],
    }).compile();
    service = module.get(AnnouncementsService);
  });

  it('publishes a due announcement and notifies its recipients', async () => {
    announcements.findOne.mockResolvedValue({
      id: 'a-1',
      title: 'Water off',
      publishedAt: null,
    });
    recipients.find.mockResolvedValue([
      { tenantId: 't-1' },
      { tenantId: 't-2' },
    ]);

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

  it('on retry, notifies only recipients not yet reached', async () => {
    announcements.findOne.mockResolvedValue({
      id: 'a-1',
      title: 'Water off',
      publishedAt: new Date(),
    });
    recipients.find.mockResolvedValue([{ tenantId: 't-2' }]);

    await service.publish('a-1');

    expect(announcements.update).not.toHaveBeenCalled();
    expect(notifications.notifyAnnouncement).toHaveBeenCalledWith(
      expect.anything(),
      ['t-2'],
    );
  });

  it('does nothing once every recipient is notified', async () => {
    announcements.findOne.mockResolvedValue({
      id: 'a-1',
      title: 'Water off',
      publishedAt: new Date(),
    });
    recipients.find.mockResolvedValue([]);

    await service.publish('a-1');

    expect(notifications.notifyAnnouncement).not.toHaveBeenCalled();
  });

  it('leaves recipients unmarked when notifying fails, so the retry reaches them', async () => {
    announcements.findOne.mockResolvedValue({
      id: 'a-1',
      title: 'Water off',
      publishedAt: null,
    });
    recipients.find.mockResolvedValue([{ tenantId: 't-1' }]);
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
