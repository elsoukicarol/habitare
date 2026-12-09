import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { safeEmit } from '../../common/events/safe-emit';
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';
import { MaintenanceRequest } from './entities/maintenance-request.entity';
import { RequestComment } from './entities/request-comment.entity';
import { ResolutionSignoff } from './entities/resolution-signoff.entity';
import { ScheduleProposal } from './entities/schedule-proposal.entity';
import { CreateRequestDto } from './dto/create-request.dto';
import {
  ProposeScheduleDto,
  CounterProposeScheduleDto,
} from './dto/schedule-request.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { BuildingsService } from '../buildings/buildings.service';
import { ResolutionPdfService } from './resolution-pdf.service';
import { S3Service } from '../../common/services/s3.service';
import { Role, RequestStatus, ScheduleStatus } from '../../common/enums';
import { User } from '../users/entities/user.entity';
import { assertCanAccessRequest } from '../../common/tenancy/tenancy';
import type { ScheduleProposedEvent } from './schedule-events';
import { logTimelineEvent } from './timeline';
import { RequestTimelineEventType } from './entities/request-timeline-event.entity';
import { DisputeRequestDto } from './dto/dispute-request.dto';
import { CloseRequestDto } from './dto/close-request.dto';
import { ResolveRequestDto } from './dto/resolve-request.dto';
import { DeclineScheduleDto } from './dto/decline-schedule.dto';
import {
  paginate,
  Paginated,
} from '../../common/pagination/pagination-query.dto';
import { ListRequestsQueryDto } from './dto/list-requests.query.dto';
import { AttachmentsService } from '../../common/attachments/attachments.service';
import { VisitRemindersService } from './visit-reminders.service';
import {
  AttachmentEntityType,
  AttachmentKind,
} from '../../common/attachments/attachment-kind.enum';

@Injectable()
export class RequestsService {
  constructor(
    @InjectRepository(MaintenanceRequest)
    private readonly requestsRepository: Repository<MaintenanceRequest>,
    @InjectRepository(RequestComment)
    private readonly commentsRepository: Repository<RequestComment>,
    @InjectRepository(ResolutionSignoff)
    private readonly signoffsRepository: Repository<ResolutionSignoff>,
    @InjectRepository(ScheduleProposal)
    private readonly proposalsRepository: Repository<ScheduleProposal>,
    private readonly buildingsService: BuildingsService,
    private readonly resolutionPdfService: ResolutionPdfService,
    private readonly s3Service: S3Service,
    private readonly attachmentsService: AttachmentsService,
    private readonly visitReminders: VisitRemindersService,
    private readonly eventEmitter: EventEmitter2,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async create(
    user: User,
    createRequestDto: CreateRequestDto,
    files: Express.Multer.File[],
  ): Promise<MaintenanceRequest> {
    const unit = await this.buildingsService.findUnitByTenant(user.id);
    if (!unit) {
      throw new BadRequestException('You are not assigned to any unit');
    }

    const requestId = uuidv4();

    type PendingUpload = {
      s3Key: string;
      filename: string;
      contentType: string;
      sizeBytes: number;
    };
    const pendingUploads: PendingUpload[] = [];
    if (files && files.length > 0) {
      for (const file of files) {
        const s3Key = this.attachmentsService.buildKey(
          requestId,
          AttachmentKind.REQUEST_PHOTO,
          file.originalname,
        );
        await this.attachmentsService.uploadFile(file.buffer, file.mimetype, s3Key);
        pendingUploads.push({
          s3Key,
          filename: file.originalname,
          contentType: file.mimetype,
          sizeBytes: file.size,
        });
      }
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MaintenanceRequest);

      const rows = await manager.query<{ next: string }[]>(
        "SELECT nextval('maintenance_request_ref_seq') AS next",
      );
      const referenceId = `REQ-${String(rows[0].next).padStart(3, '0')}`;

      const created = await repo.save(
        repo.create({
          id: requestId,
          referenceId,
          ...createRequestDto,
          tenantId: user.id,
          unitId: unit.id,
        }),
      );

      for (const upload of pendingUploads) {
        await this.attachmentsService.persist({
          manager,
          entityType: AttachmentEntityType.MAINTENANCE_REQUEST,
          entityId: created.id,
          kind: AttachmentKind.REQUEST_PHOTO,
          ...upload,
        });
      }

      await logTimelineEvent(manager, {
        requestId: created.id,
        type: RequestTimelineEventType.SUBMITTED,
        actorId: user.id,
      });

      return created;
    });

    safeEmit(this.eventEmitter, 'request.created', {
      request: saved,
      building: unit.building,
    });

    return saved;
  }

  async acknowledge(id: string, user: User): Promise<MaintenanceRequest> {
    const request = await this.findById(id, user);

    if (user.role !== Role.MAINTAINER) {
      throw new ForbiddenException('Only maintainers can acknowledge requests');
    }

    if (request.unit.building.maintainerId !== user.id) {
      throw new ForbiddenException('You are not assigned to this building');
    }

    if (request.status !== RequestStatus.OPEN) {
      throw new ConflictException(
        `Request is in status "${request.status}" and cannot be acknowledged`,
      );
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MaintenanceRequest);
      request.status = RequestStatus.ACKNOWLEDGED;
      const updated = await repo.save(request);
      await logTimelineEvent(manager, {
        requestId: id,
        type: RequestTimelineEventType.ACKNOWLEDGED,
        actorId: user.id,
      });
      return updated;
    });

    safeEmit(this.eventEmitter, 'request.acknowledged', { request: saved });

    return saved;
  }

  async findAll(
    user: User,
    query: ListRequestsQueryDto = { page: 1, limit: 20 },
  ): Promise<Paginated<MaintenanceRequest>> {
    const { page, limit, status } = query;
    const skip = (page - 1) * limit;
    const statusFilter = status ? { status } : {};

    if (user.role === Role.TENANT) {
      const [data, total] = await this.requestsRepository.findAndCount({
        where: { tenantId: user.id, ...statusFilter },
        relations: ['unit', 'comments', 'comments.author'],
        order: { createdAt: 'DESC' },
        skip,
        take: limit,
      });
      return paginate(data, total, page, limit);
    }

    if (user.role === Role.MAINTAINER) {
      const buildings = await this.buildingsService.findAllByMaintainer(user.id);
      const unitIds = buildings.flatMap((b) => b.units.map((u) => u.id));
      if (unitIds.length === 0) return paginate([], 0, page, limit);

      const [data, total] = await this.requestsRepository.findAndCount({
        where: { unitId: In(unitIds), ...statusFilter },
        relations: ['unit', 'unit.building', 'tenant', 'comments', 'comments.author'],
        order: { createdAt: 'DESC' },
        skip,
        take: limit,
      });
      return paginate(data, total, page, limit);
    }

    return paginate([], 0, page, limit);
  }

  async findById(id: string, user?: User): Promise<MaintenanceRequest> {
    const request = await this.requestsRepository.findOne({
      where: { id },
      relations: ['unit', 'unit.building', 'tenant', 'comments', 'comments.author'],
    });
    if (!request) {
      throw new NotFoundException('Request not found');
    }
    if (user) {
      assertCanAccessRequest(user, request);
    }
    return request;
  }

  async resolve(
    id: string,
    user: User,
    dto: ResolveRequestDto,
    files: Express.Multer.File[],
  ): Promise<MaintenanceRequest> {
    const request = await this.findById(id, user);

    if (user.role !== Role.MAINTAINER) {
      throw new ForbiddenException('Only maintainers can resolve requests');
    }
    if (request.unit.building.maintainerId !== user.id) {
      throw new ForbiddenException('You are not assigned to this building');
    }
    if (
      request.status === RequestStatus.CLOSED ||
      request.status === RequestStatus.RESOLVED
    ) {
      throw new ConflictException(
        `Request is in status "${request.status}" and cannot be resolved`,
      );
    }

    // Pre-upload attachments + PDF to S3 outside the DB transaction.
    const pdfFiles = files.filter((f) => f.mimetype === 'application/pdf');
    const otherFiles = files.filter((f) => f.mimetype !== 'application/pdf');
    const signoffId = uuidv4();
    const autoGeneratePdf = dto.autoGeneratePdf !== false;

    type PendingUpload = {
      kind: AttachmentKind;
      s3Key: string;
      filename: string;
      contentType: string;
      sizeBytes: number;
    };
    const pendingUploads: PendingUpload[] = [];
    const attachmentNames: string[] = [];

    for (const file of otherFiles) {
      const s3Key = this.attachmentsService.buildKey(
        signoffId,
        AttachmentKind.SIGNOFF_ATTACHMENT,
        file.originalname,
      );
      await this.attachmentsService.uploadFile(file.buffer, file.mimetype, s3Key);
      pendingUploads.push({
        kind: AttachmentKind.SIGNOFF_ATTACHMENT,
        s3Key,
        filename: file.originalname,
        contentType: file.mimetype,
        sizeBytes: file.size,
      });
      attachmentNames.push(file.originalname);
    }

    let pdfBuffer: Buffer;
    let pdfFilename: string;
    if (!autoGeneratePdf && pdfFiles.length > 0) {
      pdfBuffer = pdfFiles[0].buffer;
      pdfFilename = pdfFiles[0].originalname;
    } else {
      pdfBuffer = await this.resolutionPdfService.generateSummaryPdf({
        signoffId,
        requestTitle: request.title,
        requestDescription: request.description,
        requestCategory: request.category,
        requestPriority: request.priority,
        resolutionNotes: dto.notes,
        maintainerName: user.name,
        tenantName: request.tenant.name,
        buildingName: request.unit.building.name,
        unitNumber: request.unit.unitNumber,
        resolvedAt: new Date(),
        attachmentNames,
      });
      pdfFilename = `resolution-${signoffId}.pdf`;
    }
    const pdfKey = this.attachmentsService.buildKey(
      signoffId,
      AttachmentKind.SIGNOFF_SUMMARY_PDF,
      pdfFilename,
    );
    await this.attachmentsService.uploadFile(pdfBuffer, 'application/pdf', pdfKey);
    pendingUploads.push({
      kind: AttachmentKind.SIGNOFF_SUMMARY_PDF,
      s3Key: pdfKey,
      filename: pdfFilename,
      contentType: 'application/pdf',
      sizeBytes: pdfBuffer.length,
    });

    const { updated, savedSignoff } = await this.dataSource.transaction(async (manager) => {
      const requestRepo = manager.getRepository(MaintenanceRequest);
      const signoffRepo = manager.getRepository(ResolutionSignoff);

      request.status = RequestStatus.RESOLVED;
      const updated = await requestRepo.save(request);

      const savedSignoff = await signoffRepo.save(
        signoffRepo.create({
          id: signoffId,
          requestId: request.id,
          tenantId: request.tenantId,
          maintainerId: user.id,
          resolutionNotes: dto.notes,
        }),
      );

      for (const upload of pendingUploads) {
        await this.attachmentsService.persist({
          manager,
          entityType: AttachmentEntityType.RESOLUTION_SIGNOFF,
          entityId: savedSignoff.id,
          kind: upload.kind,
          s3Key: upload.s3Key,
          filename: upload.filename,
          contentType: upload.contentType,
          sizeBytes: upload.sizeBytes,
        });
      }

      await logTimelineEvent(manager, {
        requestId: request.id,
        type: RequestTimelineEventType.RESOLVED,
        actorId: user.id,
        metadata: { signoffId: savedSignoff.id },
      });

      return { updated, savedSignoff };
    });

    safeEmit(this.eventEmitter, 'request.resolved', {
      request: updated,
      signoff: savedSignoff,
    });

    return updated;
  }

  async dispute(
    id: string,
    user: User,
    dto: DisputeRequestDto,
  ): Promise<MaintenanceRequest> {
    const request = await this.findById(id, user);

    if (user.role !== Role.TENANT) {
      throw new ForbiddenException('Only the tenant can dispute a resolution');
    }
    if (request.tenantId !== user.id) {
      throw new ForbiddenException('You are not the tenant on this request');
    }
    if (request.status !== RequestStatus.RESOLVED) {
      throw new ConflictException(
        `Request is in status "${request.status}" and cannot be disputed`,
      );
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MaintenanceRequest);
      request.status = RequestStatus.DISPUTED;
      const updated = await repo.save(request);
      await logTimelineEvent(manager, {
        requestId: request.id,
        type: RequestTimelineEventType.DISPUTED,
        actorId: user.id,
        note: dto.reason,
        metadata: dto.notes ? { notes: dto.notes } : undefined,
      });
      return updated;
    });

    safeEmit(this.eventEmitter, 'request.disputed', {
      request: saved,
      reason: dto.reason,
    });

    return saved;
  }

  async closeWithoutResolving(
    id: string,
    user: User,
    dto: CloseRequestDto,
  ): Promise<MaintenanceRequest> {
    const request = await this.findById(id, user);

    if (user.role !== Role.MAINTAINER) {
      throw new ForbiddenException('Only maintainers can close requests');
    }
    if (request.unit.building.maintainerId !== user.id) {
      throw new ForbiddenException('You are not assigned to this building');
    }
    if (request.status === RequestStatus.CLOSED) {
      throw new ConflictException('Request is already closed');
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(MaintenanceRequest);
      request.status = RequestStatus.CLOSED;
      const updated = await repo.save(request);
      await logTimelineEvent(manager, {
        requestId: request.id,
        type: RequestTimelineEventType.CLOSED_WITHOUT_RESOLVING,
        actorId: user.id,
        note: dto.reason,
      });
      return updated;
    });

    safeEmit(this.eventEmitter, 'request.closedWithoutResolving', {
      request: saved,
      reason: dto.reason,
    });

    return saved;
  }

  /**
   * Unified create endpoint: initial proposal OR counter-proposal.
   *
   * If an active PENDING proposal exists:
   *   - created by the caller: 409 (cannot counter your own)
   *   - created by the other party: atomically mark the existing proposal
   *     COUNTER_PROPOSED with `supersededByProposalId` pointing at the new
   *     row, then insert the new PENDING row. The partial unique index on
   *     (request_id) WHERE status='PENDING' guarantees that only one PENDING
   *     row ever exists per request.
   */
  async createScheduleProposal(
    requestId: string,
    user: User,
    dto: ProposeScheduleDto,
  ): Promise<ScheduleProposal> {
    const request = await this.findById(requestId);
    this.validateScheduleAccess(request, user);

    const proposedDate = new Date(dto.proposedDate);
    if (proposedDate <= new Date()) {
      throw new BadRequestException('Proposed date must be in the future');
    }

    const newProposalId = uuidv4();

    const { saved, isCounter } = await this.dataSource.transaction(
      async (manager) => {
        const repo = manager.getRepository(ScheduleProposal);

        const activePending = await repo.findOne({
          where: { requestId, status: ScheduleStatus.PENDING },
          lock: { mode: 'pessimistic_write' },
        });

        let isCounter = false;
        if (activePending) {
          if (activePending.proposedById === user.id) {
            throw new ConflictException(
              'You already have a pending proposal on this request',
            );
          }
          isCounter = true;
          activePending.status = ScheduleStatus.COUNTER_PROPOSED;
          activePending.respondedAt = new Date();
          activePending.supersededByProposalId = newProposalId;
          await repo.save(activePending);
        }

        const saved = await repo.save(
          repo.create({
            id: newProposalId,
            requestId,
            proposedById: user.id,
            proposedDate,
            notes: dto.notes || null,
          }),
        );

        await logTimelineEvent(manager, {
          requestId,
          type: isCounter
            ? RequestTimelineEventType.SCHEDULE_COUNTERED
            : RequestTimelineEventType.SCHEDULE_PROPOSED,
          actorId: user.id,
          metadata: {
            proposalId: saved.id,
            proposedDate: proposedDate.toISOString(),
          },
        });

        return { saved, isCounter };
      },
    );

    const event: ScheduleProposedEvent = {
      request,
      proposal: saved,
      proposedBy: user,
    };
    safeEmit(
      this.eventEmitter,
      isCounter ? 'schedule.counterProposed' : 'schedule.proposed',
      event,
    );

    return saved;
  }

  async acceptSchedule(
    requestId: string,
    proposalId: string,
    user: User,
  ): Promise<ScheduleProposal> {
    const request = await this.findById(requestId);
    const proposal = await this.findProposalOrFail(proposalId, requestId);

    this.validateScheduleAccess(request, user);

    if (proposal.proposedById === user.id) {
      throw new ConflictException('You cannot accept your own proposal');
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const proposalRepo = manager.getRepository(ScheduleProposal);
      const requestRepo = manager.getRepository(MaintenanceRequest);

      proposal.status = ScheduleStatus.ACCEPTED;
      proposal.respondedAt = new Date();
      const savedProposal = await proposalRepo.save(proposal);

      request.scheduledDate = proposal.proposedDate;
      await this.visitReminders.schedule(
        manager,
        requestId,
        proposal.proposedDate,
      );
      if (
        request.status === RequestStatus.OPEN ||
        request.status === RequestStatus.ACKNOWLEDGED
      ) {
        request.status = RequestStatus.IN_PROGRESS;
      }
      await requestRepo.save(request);

      await logTimelineEvent(manager, {
        requestId,
        type: RequestTimelineEventType.SCHEDULE_ACCEPTED,
        actorId: user.id,
        metadata: {
          proposalId: savedProposal.id,
          scheduledDate: proposal.proposedDate.toISOString(),
        },
      });

      return savedProposal;
    });

    safeEmit(this.eventEmitter, 'schedule.accepted', {
      request,
      proposal: saved,
      acceptedBy: user,
    });

    return saved;
  }

  async declineScheduleProposal(
    requestId: string,
    proposalId: string,
    user: User,
    dto: DeclineScheduleDto,
  ): Promise<ScheduleProposal> {
    const request = await this.findById(requestId);
    const proposal = await this.findProposalOrFail(proposalId, requestId);

    this.validateScheduleAccess(request, user);

    if (proposal.proposedById === user.id) {
      throw new ConflictException('You cannot decline your own proposal');
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ScheduleProposal);

      proposal.status = ScheduleStatus.DECLINED;
      proposal.respondedAt = new Date();
      proposal.declineReason = dto.reason;
      const savedProposal = await repo.save(proposal);

      await logTimelineEvent(manager, {
        requestId,
        type: RequestTimelineEventType.SCHEDULE_DECLINED,
        actorId: user.id,
        note: dto.reason,
        metadata: { proposalId: savedProposal.id },
      });

      return savedProposal;
    });

    safeEmit(this.eventEmitter, 'schedule.declined', {
      request,
      proposal: saved,
      declinedBy: user,
      reason: dto.reason,
    });

    return saved;
  }

  async getScheduleProposals(
    requestId: string,
    user: User,
  ): Promise<ScheduleProposal[]> {
    const request = await this.findById(requestId);
    this.validateScheduleAccess(request, user);

    return this.proposalsRepository.find({
      where: { requestId },
      relations: ['proposedBy'],
      order: { createdAt: 'DESC' },
    });
  }

  private validateScheduleAccess(request: MaintenanceRequest, user: User): void {
    const isMaintainer = request.unit.building.maintainerId === user.id;
    const isTenant = request.tenantId === user.id;

    if (!isMaintainer && !isTenant) {
      throw new ForbiddenException('You are not authorized to manage this schedule');
    }
  }

  private async findProposalOrFail(
    proposalId: string,
    requestId: string,
  ): Promise<ScheduleProposal> {
    const proposal = await this.proposalsRepository.findOne({
      where: { id: proposalId, requestId },
      relations: ['proposedBy'],
    });

    if (!proposal) {
      throw new NotFoundException('Schedule proposal not found');
    }

    if (proposal.status !== ScheduleStatus.PENDING) {
      throw new BadRequestException(
        `This proposal has already been ${proposal.status.toLowerCase()}`,
      );
    }

    return proposal;
  }

  async addComment(
    requestId: string,
    user: User,
    createCommentDto: CreateCommentDto,
  ): Promise<RequestComment> {
    const request = await this.findById(requestId);

    const isTenant = request.tenantId === user.id;
    const isMaintainer = request.unit.building.maintainerId === user.id;

    if (!isTenant && !isMaintainer) {
      throw new ForbiddenException(
        'You are not authorized to comment on this request',
      );
    }

    const comment = this.commentsRepository.create({
      requestId,
      authorId: user.id,
      message: createCommentDto.message,
    });

    return this.commentsRepository.save(comment);
  }

  async getSignoff(requestId: string, user: User): Promise<ResolutionSignoff> {
    const signoff = await this.signoffsRepository.findOne({
      where: { requestId },
      relations: ['request', 'maintainer'],
    });

    if (!signoff) {
      throw new NotFoundException('No resolution sign-off found for this request');
    }

    if (signoff.tenantId !== user.id && signoff.maintainerId !== user.id) {
      throw new ForbiddenException('You are not authorized to view this sign-off');
    }

    return signoff;
  }

  async signResolution(
    requestId: string,
    user: User,
    signedPdfFile?: Express.Multer.File,
  ): Promise<ResolutionSignoff> {
    const signoff = await this.signoffsRepository.findOne({
      where: { requestId, tenantId: user.id },
      relations: ['request'],
    });

    if (!signoff) {
      throw new NotFoundException('No resolution sign-off found for this request');
    }

    if (signoff.signed) {
      throw new BadRequestException('This resolution has already been signed');
    }

    let pendingSignedPdf:
      | { s3Key: string; filename: string; contentType: string; sizeBytes: number }
      | null = null;
    if (signedPdfFile) {
      const s3Key = this.attachmentsService.buildKey(
        signoff.id,
        AttachmentKind.SIGNOFF_SIGNED_PDF,
        signedPdfFile.originalname,
      );
      await this.attachmentsService.uploadFile(
        signedPdfFile.buffer,
        'application/pdf',
        s3Key,
      );
      pendingSignedPdf = {
        s3Key,
        filename: signedPdfFile.originalname,
        contentType: 'application/pdf',
        sizeBytes: signedPdfFile.size,
      };
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const signoffRepo = manager.getRepository(ResolutionSignoff);
      const requestRepo = manager.getRepository(MaintenanceRequest);

      signoff.signed = true;
      signoff.signedAt = new Date();
      const savedSignoff = await signoffRepo.save(signoff);

      if (pendingSignedPdf) {
        await this.attachmentsService.persist({
          manager,
          entityType: AttachmentEntityType.RESOLUTION_SIGNOFF,
          entityId: savedSignoff.id,
          kind: AttachmentKind.SIGNOFF_SIGNED_PDF,
          ...pendingSignedPdf,
        });
      }

      await requestRepo.update(requestId, { status: RequestStatus.CLOSED });

      await logTimelineEvent(manager, {
        requestId,
        type: RequestTimelineEventType.SIGNED_OFF,
        actorId: user.id,
        metadata: { signoffId: savedSignoff.id },
      });

      return savedSignoff;
    });

    safeEmit(this.eventEmitter, 'request.signoffCompleted', { signoff: saved });

    return saved;
  }
}
