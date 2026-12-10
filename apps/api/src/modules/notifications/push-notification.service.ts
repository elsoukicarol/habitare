import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as admin from 'firebase-admin';
import { DeviceToken } from './entities/device-token.entity';
import {
  NotificationChannel,
  NotificationPayload,
} from './interfaces/notification-channel.interface';
import { initializeFirebase } from '../../config/firebase.config';

// FCM's sendEachForMulticast rejects more than 500 tokens per call.
const FCM_MULTICAST_LIMIT = 500;

@Injectable()
export class PushNotificationService
  implements NotificationChannel, OnModuleInit
{
  private messaging: admin.messaging.Messaging | null = null;
  private readonly logger = new Logger(PushNotificationService.name);

  constructor(
    @InjectRepository(DeviceToken)
    private readonly deviceTokensRepository: Repository<DeviceToken>,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit() {
    this.messaging = initializeFirebase(this.configService);
  }

  async send(userId: string, payload: NotificationPayload): Promise<void> {
    if (!this.messaging) return;

    const tokens = await this.deviceTokensRepository.find({
      where: { userId },
    });

    if (tokens.length === 0) return;

    await this.sendToTokens(
      tokens.map((t) => t.token),
      payload,
    );
  }

  async sendBulk(
    userIds: string[],
    payload: NotificationPayload,
  ): Promise<void> {
    if (!this.messaging || userIds.length === 0) return;

    const tokens = await this.deviceTokensRepository.find({
      where: { userId: In(userIds) },
    });

    if (tokens.length === 0) return;

    await this.sendToTokens(
      tokens.map((t) => t.token),
      payload,
    );
  }

  /**
   * Idempotent upsert keyed by token.
   * Returns `{ device, created }` so the controller can emit 201 on new
   * registrations and 200 on refresh of an existing token (possibly re-
   * associating it with a different user on device-switch).
   */
  async registerDevice(
    userId: string,
    token: string,
    platform: string,
  ): Promise<{ device: DeviceToken; created: boolean }> {
    const existing = await this.deviceTokensRepository.findOne({
      where: { token },
    });
    if (existing) {
      existing.userId = userId;
      existing.platform = platform as any;
      const saved = await this.deviceTokensRepository.save(existing);
      return { device: saved, created: false };
    }
    const created = this.deviceTokensRepository.create({
      userId,
      token,
      platform: platform as any,
    });
    const saved = await this.deviceTokensRepository.save(created);
    return { device: saved, created: true };
  }

  async unregisterDevice(userId: string, token: string): Promise<void> {
    // Scoped to the caller: a token can only be removed by the user it is
    // registered to. Idempotent, and silent either way, so the response never
    // reveals whether someone else's token exists. Also means that once
    // registerDevice re-points a shared device to a new user, the previous
    // user's sign-out can no longer unregister it.
    await this.deviceTokensRepository.delete({ token, userId });
  }

  private async sendToTokens(
    tokens: string[],
    payload: NotificationPayload,
  ): Promise<void> {
    if (!this.messaging) return;

    for (let i = 0; i < tokens.length; i += FCM_MULTICAST_LIMIT) {
      try {
        await this.messaging.sendEachForMulticast({
          tokens: tokens.slice(i, i + FCM_MULTICAST_LIMIT),
          notification: {
            title: payload.title,
            body: payload.body,
          },
          data: payload.data,
          ...(payload.urgent
            ? {
                android: { priority: 'high' as const },
                // Needs the Time Sensitive Notifications entitlement in the
                // iOS app; without it iOS treats the push as active.
                apns: {
                  payload: { aps: { 'interruption-level': 'time-sensitive' } },
                },
              }
            : {}),
        });
      } catch (error) {
        this.logger.error('Failed to send push notification', error);
      }
    }
  }
}
