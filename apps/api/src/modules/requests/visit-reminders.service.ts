import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { MaintenanceRequest } from './entities/maintenance-request.entity';
import { RequestStatus } from '../../common/enums';
import { JobsService, QUEUES } from '../../common/jobs/jobs.service';
import { NotificationsService } from '../notifications/notifications.service';

export type ReminderKind = '24h' | '5m';

export type VisitReminderJob = {
  requestId: string;
  /** The visit time this reminder was created for, as an ISO string. */
  visitAt: string;
  kind: ReminderKind;
};

const LEAD_MS: Record<ReminderKind, number> = {
  '24h': 24 * 60 * 60 * 1000,
  '5m': 5 * 60 * 1000,
};

// A visit can be live on an in-progress request, or on a disputed one, where
// the technician returns to finish the job.
const VISIT_STATUSES: RequestStatus[] = [
  RequestStatus.IN_PROGRESS,
  RequestStatus.DISPUTED,
];

/**
 * Reminds the tenant 24 hours and 5 minutes before a confirmed visit.
 *
 * Reminders are never cancelled. Each job carries the visit time it was made
 * for, and is dropped when it runs if the request has moved on - rescheduled,
 * resolved or closed - or if it runs only after the visit time (an outage or
 * retry backoff), when the reminder would be wrong. A reschedule simply
 * enqueues a fresh pair.
 */
@Injectable()
export class VisitRemindersService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(MaintenanceRequest)
    private readonly requestsRepository: Repository<MaintenanceRequest>,
    private readonly notificationsService: NotificationsService,
    private readonly jobs: JobsService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.jobs.work<VisitReminderJob>(QUEUES.VISIT_REMINDER, (job) =>
      this.remind(job),
    );
  }

  /** Enqueue as part of the transaction that confirms the visit. */
  async schedule(
    manager: EntityManager,
    requestId: string,
    visitAt: Date,
    now = new Date(),
  ): Promise<void> {
    const iso = visitAt.toISOString();
    for (const kind of Object.keys(LEAD_MS) as ReminderKind[]) {
      const startAfter = new Date(visitAt.getTime() - LEAD_MS[kind]);
      if (startAfter <= now) continue; // visit is sooner than this reminder's lead
      await this.jobs.enqueue<VisitReminderJob>(
        manager,
        QUEUES.VISIT_REMINDER,
        { requestId, visitAt: iso, kind },
        { startAfter, dedupeKey: `${requestId}:${iso}:${kind}` },
      );
    }
  }

  async remind(job: VisitReminderJob, now = new Date()): Promise<void> {
    if (new Date(job.visitAt) <= now) return; // too late to be useful

    const request = await this.requestsRepository.findOne({
      where: { id: job.requestId },
    });
    if (
      !request ||
      !VISIT_STATUSES.includes(request.status) ||
      request.scheduledDate?.toISOString() !== job.visitAt
    ) {
      return; // stale
    }
    await this.notificationsService.notifyVisitReminder(request, job.kind);
  }
}
