import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Not, Repository } from 'typeorm';
import { Announcement } from './entities/announcement.entity';
import { AnnouncementRecipient } from './entities/announcement-recipient.entity';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { BuildingsService } from '../buildings/buildings.service';
import { User } from '../users/entities/user.entity';
import { Role } from '../../common/enums';
import { JobsService, QUEUES } from '../../common/jobs/jobs.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  paginate,
  Paginated,
  PaginationQueryDto,
} from '../../common/pagination/pagination-query.dto';

type PublishJob = { announcementId: string };

@Injectable()
export class AnnouncementsService implements OnApplicationBootstrap {
  constructor(
    @InjectRepository(Announcement)
    private readonly announcementsRepository: Repository<Announcement>,
    @InjectRepository(AnnouncementRecipient)
    private readonly recipientsRepository: Repository<AnnouncementRecipient>,
    private readonly buildingsService: BuildingsService,
    private readonly notificationsService: NotificationsService,
    private readonly jobs: JobsService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.jobs.work<PublishJob>(QUEUES.ANNOUNCEMENT_PUBLISH, (job) =>
      this.publish(job.announcementId),
    );
  }

  async create(
    user: User,
    createAnnouncementDto: CreateAnnouncementDto,
  ): Promise<Announcement> {
    const building = await this.buildingsService.findById(
      createAnnouncementDto.buildingId,
    );

    if (building.maintainerId !== user.id) {
      throw new ForbiddenException('You are not authorized to create announcements for this building');
    }

    const unitTenants = await this.buildingsService.findTenantsByBuilding(building.id);
    const buildingTenantIds = unitTenants.map((ut) => ut.tenantId);

    let tenantIds: string[];
    if (createAnnouncementDto.tenantIds?.length) {
      tenantIds = createAnnouncementDto.tenantIds.filter((id) =>
        buildingTenantIds.includes(id),
      );
    } else if (createAnnouncementDto.unitIds?.length) {
      tenantIds = unitTenants
        .filter((ut) => createAnnouncementDto.unitIds!.includes(ut.unitId))
        .map((ut) => ut.tenantId);
    } else {
      tenantIds = buildingTenantIds;
    }

    // A scheduled announcement is held back - no notification, invisible to
    // tenants - until its publish job runs. A time already past publishes now.
    const now = new Date();
    const scheduledDate = createAnnouncementDto.scheduledDate
      ? new Date(createAnnouncementDto.scheduledDate)
      : null;
    const publishNow = !scheduledDate || scheduledDate <= now;

    const saved = await this.dataSource.transaction(async (manager) => {
      const announcementRepo = manager.getRepository(Announcement);
      const recipientRepo = manager.getRepository(AnnouncementRecipient);

      const savedAnnouncement = await announcementRepo.save(
        announcementRepo.create({
          ...createAnnouncementDto,
          createdById: user.id,
          scheduledDate,
          publishedAt: publishNow ? now : null,
        }),
      );

      if (tenantIds.length > 0) {
        await recipientRepo.save(
          tenantIds.map((tenantId) =>
            recipientRepo.create({
              announcementId: savedAnnouncement.id,
              tenantId,
            }),
          ),
        );
      }

      await this.jobs.enqueue<PublishJob>(
        manager,
        QUEUES.ANNOUNCEMENT_PUBLISH,
        { announcementId: savedAnnouncement.id },
        {
          startAfter: publishNow ? undefined : scheduledDate,
          dedupeKey: savedAnnouncement.id,
        },
      );

      return savedAnnouncement;
    });

    return saved;
  }

  /**
   * Publish job: make the announcement visible, then notify every recipient
   * not yet notified. Safe to retry - a rerun only reaches the remainder.
   *
   * Recipients were chosen at creation, possibly weeks earlier. Anyone who has
   * since left the building is dropped here - no notification, and no row, so
   * the announcement never shows in their feed.
   */
  async publish(announcementId: string): Promise<void> {
    const announcement = await this.announcementsRepository.findOne({
      where: { id: announcementId },
    });
    if (!announcement) return; // deleted before its time

    if (!announcement.publishedAt) {
      await this.announcementsRepository.update(
        { id: announcementId, publishedAt: IsNull() },
        { publishedAt: new Date() },
      );
    }

    const pending = await this.recipientsRepository.find({
      where: { announcementId, notifiedAt: IsNull() },
    });
    if (pending.length === 0) return;

    const residents = new Set(
      (
        await this.buildingsService.findTenantsByBuilding(
          announcement.buildingId,
        )
      ).map((ut) => ut.tenantId),
    );
    const departed = pending
      .filter((r) => !residents.has(r.tenantId))
      .map((r) => r.tenantId);
    if (departed.length > 0) {
      await this.recipientsRepository.delete({
        announcementId,
        tenantId: In(departed),
      });
    }

    const tenantIds = pending
      .map((r) => r.tenantId)
      .filter((id) => residents.has(id));
    if (tenantIds.length === 0) return;

    await this.notificationsService.notifyAnnouncement(announcement, tenantIds);
    await this.recipientsRepository.update(
      { announcementId, tenantId: In(tenantIds) },
      { notifiedAt: new Date() },
    );
  }

  async findForTenant(
    tenantId: string,
    query: PaginationQueryDto = { page: 1, limit: 20 },
  ): Promise<Paginated<Announcement>> {
    const { page, limit } = query;
    const skip = (page - 1) * limit;

    const [recipients, total] = await this.recipientsRepository.findAndCount({
      where: { tenantId, announcement: { publishedAt: Not(IsNull()) } },
      relations: ['announcement', 'announcement.createdBy'],
      order: { announcement: { publishedAt: 'DESC' } },
      skip,
      take: limit,
    });

    const data = recipients.map(
      (r) => ({ ...r.announcement, readAt: r.readAt } as unknown as Announcement),
    );
    return paginate(data, total, page, limit);
  }

  async findByCreator(
    createdById: string,
    query: PaginationQueryDto = { page: 1, limit: 20 },
  ): Promise<Paginated<Announcement>> {
    const { page, limit } = query;
    const [data, total] = await this.announcementsRepository.findAndCount({
      where: { createdById },
      relations: ['building', 'recipients'],
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return paginate(data, total, page, limit);
  }

  async findAll(): Promise<Announcement[]> {
    return this.announcementsRepository.find({
      relations: ['building', 'recipients', 'createdBy'],
      order: { createdAt: 'DESC' },
    });
  }

  async findById(id: string, user: User): Promise<Announcement> {
    const announcement = await this.announcementsRepository.findOne({
      where: { id },
      relations: ['building', 'createdBy', 'recipients'],
    });
    if (!announcement) {
      throw new NotFoundException('Announcement not found');
    }

    // Scope: tenant must be a recipient; maintainer must be the creator or assigned to the building.
    if (user.role === Role.TENANT) {
      const isRecipient = announcement.recipients?.some(
        (r) => r.tenantId === user.id,
      );
      if (!isRecipient || !announcement.publishedAt) {
        throw new NotFoundException('Announcement not found');
      }
    } else if (user.role === Role.MAINTAINER) {
      const isCreator = announcement.createdById === user.id;
      const isAssigned = announcement.building?.maintainerId === user.id;
      if (!isCreator && !isAssigned) {
        throw new NotFoundException('Announcement not found');
      }
    }
    // SUPER_ADMIN: no scope check

    return announcement;
  }

  async markAsRead(
    announcementId: string,
    tenantId: string,
  ): Promise<AnnouncementRecipient> {
    const recipient = await this.recipientsRepository.findOne({
      where: { announcementId, tenantId },
    });

    if (!recipient) {
      throw new NotFoundException('Announcement not found for this tenant');
    }

    recipient.readAt = new Date();
    return this.recipientsRepository.save(recipient);
  }
}
