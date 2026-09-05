import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { InvitationsService } from './invitations.service';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums';
import { User } from '../users/entities/user.entity';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { ApiStandardErrors } from '../../common/decorators/api-standard-errors.decorator';

@ApiTags('Invitations')
@ApiBearerAuth('bearerAuth')
@Controller('invitations')
export class InvitationsController {
  constructor(private readonly invitationsService: InvitationsService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.MAINTAINER)
  @ApiOperation({
    summary: 'List invitations in caller scope, with by-status counts',
  })
  @ApiResponse({ status: 200, description: 'Paginated invitations + counts' })
  @ApiStandardErrors()
  list(@CurrentUser() user: User, @Query() query: PaginationQueryDto) {
    return this.invitationsService.listForUser(user, query);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.MAINTAINER)
  @ApiOperation({
    summary: 'Send a new invitation (role inferred from body)',
    description:
      'Admins may invite maintainers/tenants for any building; maintainers may invite tenants for units in their assigned buildings.',
  })
  @ApiResponse({
    status: 201,
    description:
      'Invitation sent. `token` is the raw link token — only ever returned here.',
  })
  @ApiStandardErrors()
  create(@CurrentUser() user: User, @Body() dto: CreateInvitationDto) {
    return this.invitationsService.createUnified(user, dto);
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.MAINTAINER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Revoke a pending invitation' })
  @ApiResponse({ status: 204, description: 'Revoked' })
  @ApiStandardErrors()
  async revoke(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    await this.invitationsService.revoke(id, user);
  }

  @Post(':id/resend')
  @Roles(Role.SUPER_ADMIN, Role.MAINTAINER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Re-issue a pending invitation with a fresh token and expiry',
  })
  @ApiResponse({
    status: 200,
    description:
      'Invitation re-sent. `token` is the new raw link token; the previous one stops working.',
  })
  @ApiStandardErrors()
  resend(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.invitationsService.resend(id, user.id);
  }
}
