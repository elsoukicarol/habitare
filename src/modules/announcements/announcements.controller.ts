import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import { AnnouncementsService } from './announcements.service';
import { CreateAnnouncementDto } from './dto/create-announcement.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums';
import { User } from '../users/entities/user.entity';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';

@Controller('announcements')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Post()
  @Roles(Role.MAINTAINER)
  create(
    @CurrentUser() user: User,
    @Body() createAnnouncementDto: CreateAnnouncementDto,
  ) {
    return this.announcementsService.create(user, createAnnouncementDto);
  }

  @Get()
  @Roles(Role.TENANT, Role.MAINTAINER, Role.LANDLORD, Role.SUPER_ADMIN)
  findAll(@CurrentUser() user: User, @Query() query: PaginationQueryDto) {
    if (user.role === Role.TENANT) {
      return this.announcementsService.findForTenant(user.id, query);
    }
    return this.announcementsService.findByCreator(user.id, query);
  }

  @Get(':id')
  @Roles(Role.TENANT, Role.MAINTAINER, Role.LANDLORD, Role.SUPER_ADMIN)
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.announcementsService.findById(id, user);
  }

  @Patch(':id/read')
  @Roles(Role.TENANT)
  markAsRead(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    return this.announcementsService.markAsRead(id, user.id);
  }
}
