import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Announcement } from './entities/announcement.entity';
import { AnnouncementRecipient } from './entities/announcement-recipient.entity';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { BuildingsService } from '../buildings/buildings.service';
import { User } from '../users/entities/user.entity';
import { Role } from '../../common/enums';
import { safeEmit } from '../../common/events/safe-emit';
import {
  paginate,
  Paginated,
  PaginationQueryDto,
} from '../../common/pagination/pagination-query.dto';

@Injectable()
export class AnnouncementsService {
  constructor(
    @InjectRepository(Announcement)
    private readonly announcementsRepository: Repository<Announcement>,
    @InjectRepository(AnnouncementRecipient)
    private readonly recipientsRepository: Repository<AnnouncementRecipient>,
    private readonly buildingsService: BuildingsService,
    private readonly eventEmitter: EventEmitter2,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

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

    const saved = await this.dataSource.transaction(async (manager) => {
      const announcementRepo = manager.getRepository(Announcement);
      const recipientRepo = manager.getRepository(AnnouncementRecipient);

      const savedAnnouncement = await announcementRepo.save(
        announcementRepo.create({
          ...createAnnouncementDto,
          createdById: user.id,
          scheduledDate: createAnnouncementDto.scheduledDate
            ? new Date(createAnnouncementDto.scheduledDate)
            : null,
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

      return savedAnnouncement;
    });

    safeEmit(this.eventEmitter, 'announcement.created', {
      announcement: saved,
      tenantIds,
    });

    return saved;
  }

  async findForTenant(
    tenantId: string,
    query: PaginationQueryDto = { page: 1, limit: 20 },
  ): Promise<Paginated<Announcement>> {
    const { page, limit } = query;
    const skip = (page - 1) * limit;

    const [recipients, total] = await this.recipientsRepository.findAndCount({
      where: { tenantId },
      relations: ['announcement', 'announcement.createdBy'],
      order: { createdAt: 'DESC' },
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

    // Scope: tenant must be a recipient; maintainer must be the creator or assigned to the building; landlord must own the building.
    if (user.role === Role.TENANT) {
      const isRecipient = announcement.recipients?.some(
        (r) => r.tenantId === user.id,
      );
      if (!isRecipient) {
        throw new NotFoundException('Announcement not found');
      }
    } else if (user.role === Role.MAINTAINER) {
      const isCreator = announcement.createdById === user.id;
      const isAssigned = announcement.building?.maintainerId === user.id;
      if (!isCreator && !isAssigned) {
        throw new NotFoundException('Announcement not found');
      }
    } else if (user.role === Role.LANDLORD) {
      if (announcement.building?.ownerId !== user.id) {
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
