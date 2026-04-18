import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  UseInterceptors,
  UploadedFiles,
  ParseUUIDPipe,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { RequestsService } from './requests.service';
import { CreateRequestDto } from './dto/create-request.dto';
import { ResolveRequestDto } from './dto/resolve-request.dto';
import { DisputeRequestDto } from './dto/dispute-request.dto';
import { CloseRequestDto } from './dto/close-request.dto';
import { ProposeScheduleDto } from './dto/schedule-request.dto';
import { DeclineScheduleDto } from './dto/decline-schedule.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums';
import { User } from '../users/entities/user.entity';
import {
  DOCUMENT_MIME_TYPES,
  IMAGE_MIME_TYPES,
  IMAGE_OR_DOCUMENT_MIME_TYPES,
  multerOptions,
} from '../../common/upload/multer-options';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { AttachmentsService } from '../../common/attachments/attachments.service';
import {
  AttachmentEntityType,
  AttachmentKind,
} from '../../common/attachments/attachment-kind.enum';
import { ApiStandardErrors } from '../../common/decorators/api-standard-errors.decorator';

@ApiTags('MaintenanceRequests')
@ApiBearerAuth('bearerAuth')
@Controller('maintenance-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
export class RequestsController {
  constructor(
    private readonly requestsService: RequestsService,
    private readonly attachmentsService: AttachmentsService,
  ) {}

  @Post()
  @Roles(Role.TENANT)
  @UseInterceptors(FilesInterceptor('photos', 10, multerOptions(IMAGE_MIME_TYPES)))
  @ApiOperation({ summary: 'Submit a new maintenance request (tenant only)' })
  @ApiResponse({ status: 201, description: 'Request created' })
  @ApiStandardErrors()
  create(
    @CurrentUser() user: User,
    @Body() createRequestDto: CreateRequestDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.requestsService.create(user, createRequestDto, files || []);
  }

  @Get()
  @Roles(Role.TENANT, Role.MAINTAINER, Role.LANDLORD, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'List requests in user scope' })
  @ApiResponse({ status: 200, description: 'Paginated requests' })
  @ApiStandardErrors()
  findAll(@CurrentUser() user: User, @Query() query: PaginationQueryDto) {
    return this.requestsService.findAll(user, query);
  }

  @Get(':id')
  @Roles(Role.TENANT, Role.MAINTAINER, Role.LANDLORD, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Request detail' })
  @ApiResponse({ status: 200, description: 'Request detail' })
  @ApiStandardErrors()
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.requestsService.findById(id, user);
  }

  @Post(':id/acknowledge')
  @Roles(Role.MAINTAINER)
  @ApiOperation({ summary: 'Maintainer acknowledges ("I\'m on it")' })
  @ApiResponse({ status: 201, description: 'Request acknowledged' })
  @ApiStandardErrors()
  acknowledge(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.requestsService.acknowledge(id, user);
  }

  @Post(':id/resolve')
  @Roles(Role.MAINTAINER)
  @UseInterceptors(
    FilesInterceptor('evidence', 10, multerOptions(IMAGE_OR_DOCUMENT_MIME_TYPES)),
  )
  @ApiOperation({
    summary: 'Maintainer marks request resolved',
    description:
      'Multipart upload: notes + evidence photos + optional customPdf. When `autoGeneratePdf=true` (default), server generates a summary PDF from request/resolution details.',
  })
  @ApiResponse({ status: 201, description: 'Request resolved' })
  @ApiStandardErrors()
  resolve(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: ResolveRequestDto,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.requestsService.resolve(id, user, dto, files || []);
  }

  @Post(':id/sign-off')
  @Roles(Role.TENANT)
  @UseInterceptors(FilesInterceptor('signedPdf', 1, multerOptions(DOCUMENT_MIME_TYPES)))
  @ApiOperation({
    summary: 'Tenant signs off on resolution',
    description: 'Transitions `resolved → closed`. Optional countersigned PDF upload.',
  })
  @ApiResponse({ status: 201, description: 'Signed off' })
  @ApiStandardErrors()
  signOff(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @UploadedFiles() files: Express.Multer.File[],
  ) {
    return this.requestsService.signResolution(id, user, files?.[0]);
  }

  @Post(':id/dispute')
  @Roles(Role.TENANT)
  @ApiOperation({ summary: 'Tenant disputes a resolution' })
  @ApiResponse({ status: 201, description: 'Dispute recorded' })
  @ApiStandardErrors()
  dispute(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: DisputeRequestDto,
  ) {
    return this.requestsService.dispute(id, user, dto);
  }

  @Post(':id/close-without-resolving')
  @Roles(Role.MAINTAINER)
  @ApiOperation({
    summary: 'Maintainer closes a request without resolving (e.g., withdrawn)',
  })
  @ApiResponse({ status: 201, description: 'Closed' })
  @ApiStandardErrors()
  closeWithoutResolving(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: CloseRequestDto,
  ) {
    return this.requestsService.closeWithoutResolving(id, user, dto);
  }

  // --- Schedule proposals (nested) ---

  @Post(':id/schedule-proposals')
  @Roles(Role.TENANT, Role.MAINTAINER)
  @ApiOperation({
    summary: 'Create a schedule proposal (initial OR counter-proposal)',
    description:
      'If a PENDING proposal from the other party exists, this endpoint atomically marks it `countered` and inserts the new one.',
  })
  @ApiResponse({ status: 201, description: 'Proposal created' })
  @ApiStandardErrors()
  createScheduleProposal(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: ProposeScheduleDto,
  ) {
    return this.requestsService.createScheduleProposal(id, user, dto);
  }

  @Post(':id/schedule-proposals/:proposalId/accept')
  @Roles(Role.TENANT, Role.MAINTAINER)
  @ApiOperation({ summary: 'Accept a pending schedule proposal' })
  @ApiResponse({ status: 201, description: 'Accepted' })
  @ApiStandardErrors()
  acceptScheduleProposal(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
    @CurrentUser() user: User,
  ) {
    return this.requestsService.acceptSchedule(id, proposalId, user);
  }

  @Post(':id/schedule-proposals/:proposalId/decline')
  @Roles(Role.TENANT, Role.MAINTAINER)
  @ApiOperation({
    summary: 'Decline a schedule proposal without countering',
    description:
      'Hard rejection with a reason. Use `POST /schedule-proposals` (counter-propose) instead to reject with an alternative in one atomic step.',
  })
  @ApiResponse({ status: 201, description: 'Declined' })
  @ApiStandardErrors()
  declineScheduleProposal(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('proposalId', ParseUUIDPipe) proposalId: string,
    @CurrentUser() user: User,
    @Body() dto: DeclineScheduleDto,
  ) {
    return this.requestsService.declineScheduleProposal(id, proposalId, user, dto);
  }

  @Get(':id/schedule')
  @Roles(Role.TENANT, Role.MAINTAINER, Role.LANDLORD, Role.SUPER_ADMIN)
  getScheduleProposals(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.requestsService.getScheduleProposals(id, user);
  }

  // --- Comments ---

  @Post(':id/comments')
  @Roles(Role.TENANT, Role.MAINTAINER)
  @ApiOperation({ summary: 'Post a comment on a request' })
  @ApiResponse({ status: 201, description: 'Comment created' })
  @ApiStandardErrors()
  addComment(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() createCommentDto: CreateCommentDto,
  ) {
    return this.requestsService.addComment(id, user, createCommentDto);
  }

  // --- Photo / attachment downloads ---

  @Get(':id/photo-urls')
  @Roles(Role.TENANT, Role.MAINTAINER, Role.LANDLORD, Role.SUPER_ADMIN)
  async getPhotoUrls(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    await this.requestsService.findById(id, user);
    const photos = await this.attachmentsService.findByEntity(
      AttachmentEntityType.MAINTENANCE_REQUEST,
      id,
      AttachmentKind.REQUEST_PHOTO,
    );
    return Promise.all(photos.map((a) => this.attachmentsService.getSignedUrl(a)));
  }

  @Get(':id/photos/:index')
  @Roles(Role.TENANT, Role.MAINTAINER, Role.LANDLORD, Role.SUPER_ADMIN)
  async downloadPhoto(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index') index: string,
    @CurrentUser() user: User,
    @Res() res: Response,
  ) {
    await this.requestsService.findById(id, user);
    const idx = parseInt(index, 10);
    const photos = await this.attachmentsService.findByEntity(
      AttachmentEntityType.MAINTENANCE_REQUEST,
      id,
      AttachmentKind.REQUEST_PHOTO,
    );
    if (isNaN(idx) || idx < 0 || idx >= photos.length) {
      res.status(404).json({ message: 'Photo not found' });
      return;
    }
    const photo = photos[idx];
    const { body, contentType } = await this.attachmentsService.getStream(photo);
    res.set({
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${photo.filename}"`,
      'X-Content-Type-Options': 'nosniff',
    });
    body.pipe(res);
  }

  @Get(':id/signoff')
  @Roles(Role.TENANT, Role.MAINTAINER)
  getSignoff(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.requestsService.getSignoff(id, user);
  }

  @Get(':id/signoff/pdf')
  @Roles(Role.TENANT, Role.MAINTAINER)
  async downloadPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Res() res: Response,
  ) {
    const signoff = await this.requestsService.getSignoff(id, user);
    const pdf = await this.attachmentsService.requireOneByKind(
      AttachmentEntityType.RESOLUTION_SIGNOFF,
      signoff.id,
      AttachmentKind.SIGNOFF_SUMMARY_PDF,
    );
    const { body, contentType } = await this.attachmentsService.getStream(pdf);
    res.set({
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${pdf.filename}"`,
      'X-Content-Type-Options': 'nosniff',
    });
    body.pipe(res);
  }

  @Get(':id/signoff/attachments/:index')
  @Roles(Role.TENANT, Role.MAINTAINER)
  async downloadAttachment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index') index: string,
    @CurrentUser() user: User,
    @Res() res: Response,
  ) {
    const signoff = await this.requestsService.getSignoff(id, user);
    const idx = parseInt(index, 10);
    const attachments = await this.attachmentsService.findByEntity(
      AttachmentEntityType.RESOLUTION_SIGNOFF,
      signoff.id,
      AttachmentKind.SIGNOFF_ATTACHMENT,
    );
    if (isNaN(idx) || idx < 0 || idx >= attachments.length) {
      res.status(404).json({ message: 'Attachment not found' });
      return;
    }
    const attachment = attachments[idx];
    const { body, contentType } = await this.attachmentsService.getStream(attachment);
    res.set({
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${attachment.filename}"`,
      'X-Content-Type-Options': 'nosniff',
    });
    body.pipe(res);
  }

  @Get(':id/signoff/signed-pdf')
  @Roles(Role.TENANT, Role.MAINTAINER)
  async downloadSignedPdf(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Res() res: Response,
  ) {
    const signoff = await this.requestsService.getSignoff(id, user);
    const signed = await this.attachmentsService.findOneByKind(
      AttachmentEntityType.RESOLUTION_SIGNOFF,
      signoff.id,
      AttachmentKind.SIGNOFF_SIGNED_PDF,
    );
    if (!signed) {
      res.status(404).json({ message: 'No signed PDF available' });
      return;
    }
    const { body, contentType } = await this.attachmentsService.getStream(signed);
    res.set({
      'Content-Type': contentType,
      'Content-Disposition': `attachment; filename="${signed.filename}"`,
      'X-Content-Type-Options': 'nosniff',
    });
    body.pipe(res);
  }
}
