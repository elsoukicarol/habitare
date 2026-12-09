import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { Notification } from './entities/notification.entity';
import { NotificationType } from '../../common/enums';
import { PushNotificationService } from './push-notification.service';
import type { NotificationPayload } from './interfaces/notification-channel.interface';
import type { ScheduleProposedEvent } from '../requests/schedule-events';

interface DeepLinkView {
  requestId?: string;
  announcementId?: string;
  proposalId?: string;
}

export interface NotificationView {
  id: string;
  type: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
  deepLink: DeepLinkView;
}

function toDeepLink(n: Notification): DeepLinkView {
  if (!n.referenceId || !n.referenceType) return {};
  switch (n.referenceType) {
    case 'MaintenanceRequest':
      return { requestId: n.referenceId };
    case 'ResolutionSignoff':
      return { requestId: n.referenceId };
    case 'Announcement':
      return { announcementId: n.referenceId };
    case 'ScheduleProposal':
      return { proposalId: n.referenceId };
    default:
      return {};
  }
}

function toNotificationView(n: Notification): NotificationView {
  return {
    id: n.id,
    type: String(n.type).toLowerCase(),
    title: n.title,
    body: n.body,
    // `read` is a boolean flag today; the spec uses `readAt`. Fake the
    // timestamp from `updated_at`-like semantics: if read, use createdAt as
    // the best-available marker. Proper `read_at` column is a follow-up.
    readAt: n.read ? n.createdAt.toISOString() : null,
    createdAt: n.createdAt.toISOString(),
    deepLink: toDeepLink(n),
  };
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notificationsRepository: Repository<Notification>,
    private readonly pushService: PushNotificationService,
  ) {}

  async findByUser(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<{
    data: NotificationView[];
    total: number;
    page: number;
    limit: number;
    unreadCount: number;
  }> {
    const [notifications, total] = await this.notificationsRepository.findAndCount({
      where: { userId },
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    const unreadCount = await this.notificationsRepository.count({
      where: { userId, read: false },
    });

    return {
      data: notifications.map(toNotificationView),
      total,
      page,
      limit,
      unreadCount,
    };
  }

  async markAsRead(id: string, userId: string): Promise<NotificationView> {
    const notification = await this.notificationsRepository.findOne({
      where: { id, userId },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    if (!notification.read) {
      notification.read = true;
      await this.notificationsRepository.save(notification);
    }
    return toNotificationView(notification);
  }

  async markAllRead(userId: string): Promise<void> {
    await this.notificationsRepository.update(
      { userId, read: false },
      { read: true },
    );
  }

  // Event listeners for decoupled notification creation

  @OnEvent('request.created')
  async handleRequestCreated(payload: {
    request: any;
    building: any;
  }) {
    const { request, building } = payload;

    // Notify the maintainer
    await this.createAndPush(
      building.maintainerId,
      'New Maintenance Request',
      `${request.title} — submitted by tenant`,
      NotificationType.NEW_REQUEST,
      request.id,
      'MaintenanceRequest',
    );
  }

  @OnEvent('request.acknowledged')
  async handleRequestAcknowledged(payload: { request: any }) {
    const { request } = payload;

    await this.createAndPush(
      request.tenantId,
      'Request Acknowledged',
      `Your request "${request.title}" has been acknowledged and will be reviewed.`,
      NotificationType.REQUEST_UPDATE,
      request.id,
      'MaintenanceRequest',
    );
  }

  @OnEvent('request.statusUpdated')
  async handleRequestStatusUpdated(payload: { request: any }) {
    const { request } = payload;

    // Notify the tenant
    await this.createAndPush(
      request.tenantId,
      'Request Status Updated',
      `Your request "${request.title}" is now ${request.status}`,
      NotificationType.REQUEST_UPDATE,
      request.id,
      'MaintenanceRequest',
    );
  }

  @OnEvent('schedule.proposed')
  async handleScheduleProposed(payload: ScheduleProposedEvent) {
    const { request, proposal, proposedBy } = payload;
    const formatted = this.formatDate(proposal.proposedDate);

    // Notify the other party
    const recipientId = proposedBy.id === request.tenantId
      ? request.unit.building.maintainerId
      : request.tenantId;
    // A building can be unassigned; there is no maintainer to notify then.
    if (!recipientId) return;

    let body = `A repair for "${request.title}" has been proposed for ${formatted}.`;
    if (proposal.notes) {
      body += ` Note: ${proposal.notes}`;
    }

    await this.createAndPush(
      recipientId,
      'Schedule Proposed',
      body,
      NotificationType.REQUEST_UPDATE,
      request.id,
      'MaintenanceRequest',
    );
  }

  @OnEvent('schedule.accepted')
  async handleScheduleAccepted(payload: { request: any; proposal: any; acceptedBy: any }) {
    const { request, proposal, acceptedBy } = payload;
    const formatted = this.formatDate(proposal.proposedDate);

    // Notify the proposer that their date was accepted
    await this.createAndPush(
      proposal.proposedById,
      'Schedule Accepted',
      `The repair for "${request.title}" has been confirmed for ${formatted}.`,
      NotificationType.REQUEST_UPDATE,
      request.id,
      'MaintenanceRequest',
    );
  }

  @OnEvent('schedule.counterProposed')
  async handleScheduleCounterProposed(payload: ScheduleProposedEvent) {
    const { request, proposal, proposedBy } = payload;
    const formatted = this.formatDate(proposal.proposedDate);

    // Notify the other party about the counter-proposal
    const recipientId = proposedBy.id === request.tenantId
      ? request.unit.building.maintainerId
      : request.tenantId;
    // A building can be unassigned; there is no maintainer to notify then.
    if (!recipientId) return;

    let body = `A new time has been counter-proposed for "${request.title}": ${formatted}.`;
    if (proposal.notes) {
      body += ` Note: ${proposal.notes}`;
    }

    await this.createAndPush(
      recipientId,
      'Schedule Counter-Proposal',
      body,
      NotificationType.REQUEST_UPDATE,
      request.id,
      'MaintenanceRequest',
    );
  }

  private formatDate(date: Date | string): string {
    return new Date(date).toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  @OnEvent('request.resolved')
  async handleRequestResolved(payload: { request: any; signoff: any }) {
    const { request, signoff } = payload;

    await this.createAndPush(
      request.tenantId,
      'Request Resolved — Sign-off Required',
      `Your request "${request.title}" has been resolved. Please review and sign off on the resolution.`,
      NotificationType.REQUEST_UPDATE,
      signoff.id,
      'ResolutionSignoff',
    );
  }

  @OnEvent('request.signoffCompleted')
  async handleSignoffCompleted(payload: { signoff: any }) {
    const { signoff } = payload;

    await this.createAndPush(
      signoff.maintainerId,
      'Resolution Signed',
      `The tenant has signed off on the resolution for request.`,
      NotificationType.REQUEST_UPDATE,
      signoff.requestId,
      'MaintenanceRequest',
    );
  }

  /**
   * Called by the announcement-publish job, not an event listener: event
   * listeners swallow errors, and the job needs a throw to retry.
   */
  async notifyAnnouncement(
    announcement: { id: string; title: string },
    tenantIds: string[],
  ): Promise<void> {
    // Create in-app notifications for all tenants
    const notifications = tenantIds.map((tenantId) =>
      this.notificationsRepository.create({
        userId: tenantId,
        title: 'New Announcement',
        body: announcement.title,
        type: NotificationType.ANNOUNCEMENT,
        referenceId: announcement.id,
        referenceType: 'Announcement',
      }),
    );

    if (notifications.length > 0) {
      await this.notificationsRepository.save(notifications);
    }

    // Send push notifications in bulk
    await this.pushService.sendBulk(tenantIds, {
      title: 'New Announcement',
      body: announcement.title,
      data: { announcementId: announcement.id },
    });
  }

  /** Called by the visit-reminder job; see notifyAnnouncement. */
  async notifyVisitReminder(
    request: { id: string; title: string; tenantId: string },
    kind: '24h' | '5m',
  ): Promise<void> {
    if (kind === '24h') {
      await this.createAndPush(
        request.tenantId,
        'Maintenance visit tomorrow',
        `A technician is scheduled to visit tomorrow for "${request.title}".`,
        NotificationType.REQUEST_UPDATE,
        request.id,
        'MaintenanceRequest',
      );
    } else {
      await this.createAndPush(
        request.tenantId,
        'Technician arriving soon',
        `Your technician arrives in about 5 minutes for "${request.title}".`,
        NotificationType.REQUEST_UPDATE,
        request.id,
        'MaintenanceRequest',
        { urgent: true },
      );
    }
  }

  private async createAndPush(
    userId: string,
    title: string,
    body: string,
    type: NotificationType,
    referenceId: string,
    referenceType: string,
    pushOptions: Pick<NotificationPayload, 'urgent'> = {},
  ): Promise<void> {
    // Create in-app notification
    const notification = this.notificationsRepository.create({
      userId,
      title,
      body,
      type,
      referenceId,
      referenceType,
    });
    await this.notificationsRepository.save(notification);

    // Send push notification
    await this.pushService.send(userId, { title, body, ...pushOptions });
  }
}
