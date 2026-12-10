import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createDbTestApp, resetDatabase } from './db-test-app';
import { createUser } from './fixtures';
import { NotificationsService } from '../src/modules/notifications/notifications.service';
import { PushNotificationService } from '../src/modules/notifications/push-notification.service';
import { Notification } from '../src/modules/notifications/entities/notification.entity';
import { DeviceToken } from '../src/modules/notifications/entities/device-token.entity';
import { NotificationType, Platform } from '../src/common/enums';

describe('Phase 4 notifications + devices (integration)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let notifications: NotificationsService;
  let push: PushNotificationService;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    notifications = app.get(NotificationsService);
    push = app.get(PushNotificationService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  describe('findByUser + markAsRead + markAllRead', () => {
    it('returns paginated items with unreadCount + deepLink', async () => {
      const user = await createUser(dataSource);
      const repo = dataSource.getRepository(Notification);
      await repo.save([
        repo.create({
          userId: user.id,
          title: 'Request updated',
          body: 'A request was acknowledged',
          type: NotificationType.REQUEST_UPDATE,
          referenceId: '11111111-1111-1111-1111-111111111111',
          referenceType: 'MaintenanceRequest',
        }),
        repo.create({
          userId: user.id,
          title: 'Announcement',
          body: 'Building-wide notice',
          type: NotificationType.ANNOUNCEMENT,
          referenceId: '22222222-2222-2222-2222-222222222222',
          referenceType: 'Announcement',
        }),
      ]);

      const result = await notifications.findByUser(user.id, 1, 20);
      expect(result.total).toBe(2);
      expect(result.unreadCount).toBe(2);
      const requestUpdate = result.data.find((n) => n.type === 'request_update');
      expect(requestUpdate?.deepLink).toEqual({
        requestId: '11111111-1111-1111-1111-111111111111',
      });
      const announcement = result.data.find((n) => n.type === 'announcement');
      expect(announcement?.deepLink).toEqual({
        announcementId: '22222222-2222-2222-2222-222222222222',
      });
    });

    it('markAsRead flips readAt for that row only', async () => {
      const user = await createUser(dataSource);
      const repo = dataSource.getRepository(Notification);
      const [a, b] = await repo.save([
        repo.create({
          userId: user.id,
          title: 'A',
          body: 'a',
          type: NotificationType.REQUEST_UPDATE,
        }),
        repo.create({
          userId: user.id,
          title: 'B',
          body: 'b',
          type: NotificationType.REQUEST_UPDATE,
        }),
      ]);

      const updated = await notifications.markAsRead(a.id, user.id);
      expect(updated.readAt).not.toBeNull();

      const result = await notifications.findByUser(user.id, 1, 20);
      expect(result.unreadCount).toBe(1);
      const aRefreshed = result.data.find((n) => n.id === a.id);
      const bRefreshed = result.data.find((n) => n.id === b.id);
      expect(aRefreshed?.readAt).not.toBeNull();
      expect(bRefreshed?.readAt).toBeNull();
    });

    it('markAllRead clears the unread counter', async () => {
      const user = await createUser(dataSource);
      const repo = dataSource.getRepository(Notification);
      await repo.save(
        Array.from({ length: 3 }).map(() =>
          repo.create({
            userId: user.id,
            title: 'n',
            body: 'n',
            type: NotificationType.REQUEST_UPDATE,
          }),
        ),
      );

      await notifications.markAllRead(user.id);
      const result = await notifications.findByUser(user.id, 1, 20);
      expect(result.unreadCount).toBe(0);
    });

    it('findByUser scopes to the caller — strangers never see other users\' notifications', async () => {
      const user = await createUser(dataSource);
      const stranger = await createUser(dataSource);
      const repo = dataSource.getRepository(Notification);
      await repo.save(
        repo.create({
          userId: user.id,
          title: 'Private',
          body: 'Do not show to anyone else',
          type: NotificationType.REQUEST_UPDATE,
        }),
      );

      const strangerView = await notifications.findByUser(stranger.id, 1, 20);
      expect(strangerView.total).toBe(0);
      expect(strangerView.data).toHaveLength(0);
    });
  });

  describe('registerDevice idempotency', () => {
    it('created=true on first registration, created=false on refresh', async () => {
      const user = await createUser(dataSource);
      const token = 'device-token-alpha';

      const first = await push.registerDevice(user.id, token, Platform.IOS);
      expect(first.created).toBe(true);
      expect(first.device.token).toBe(token);

      const second = await push.registerDevice(user.id, token, Platform.IOS);
      expect(second.created).toBe(false);
      expect(second.device.id).toBe(first.device.id);

      const rows = await dataSource
        .getRepository(DeviceToken)
        .count({ where: { token } });
      expect(rows).toBe(1);
    });

    it('same token re-registered by a different user is re-associated', async () => {
      const a = await createUser(dataSource);
      const b = await createUser(dataSource);
      const token = 'shared-device-token';

      await push.registerDevice(a.id, token, Platform.IOS);
      const { device, created } = await push.registerDevice(
        b.id,
        token,
        Platform.IOS,
      );
      expect(created).toBe(false);
      expect(device.userId).toBe(b.id);

      const rows = await dataSource
        .getRepository(DeviceToken)
        .count({ where: { token } });
      expect(rows).toBe(1);
    });

    it('unregisterDevice removes the row; idempotent on missing token', async () => {
      const user = await createUser(dataSource);
      const token = 'unreg-test-token';

      await push.registerDevice(user.id, token, Platform.IOS);
      await push.unregisterDevice(user.id, token);
      const after = await dataSource
        .getRepository(DeviceToken)
        .count({ where: { token } });
      expect(after).toBe(0);

      // Second call on a non-existent token must not throw.
      await expect(
        push.unregisterDevice(user.id, token),
      ).resolves.toBeUndefined();
    });

    it("unregisterDevice leaves another user's token in place", async () => {
      const owner = await createUser(dataSource);
      const other = await createUser(dataSource);
      const token = 'owned-token';

      await push.registerDevice(owner.id, token, Platform.ANDROID);
      await expect(
        push.unregisterDevice(other.id, token),
      ).resolves.toBeUndefined();

      const row = await dataSource
        .getRepository(DeviceToken)
        .findOne({ where: { token } });
      expect(row?.userId).toBe(owner.id);
    });
  });
});
