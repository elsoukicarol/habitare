import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AdminService } from './admin.service';
import { AuthService } from '../auth/auth.service';
import { CreateUserDto } from './dto/create-user.dto';
import { AdminUpdateUserDto } from './dto/update-user.dto';
import { AdminCreateBuildingDto } from './dto/create-building.dto';
import { AdminUpdateBuildingDto } from './dto/update-building.dto';
import { ListUsersQueryDto } from './dto/list-users.query.dto';
import { AssignTenantToUnitDto } from './dto/assign-tenant-to-unit.dto';
import { CreateUnitDto } from '../buildings/dto/create-unit.dto';
import { RegisterDto } from '../auth/dto/register.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums';
import { User } from '../users/entities/user.entity';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { ApiStandardErrors } from '../../common/decorators/api-standard-errors.decorator';

@ApiTags('Admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly authService: AuthService,
  ) {}

  @Post('bootstrap')
  @ApiOperation({
    summary: 'First-time super-admin bootstrap (public; fails if one exists)',
    description:
      'Only succeeds when no SUPER_ADMIN exists in the database. Subsequent calls return 403.',
  })
  @ApiResponse({ status: 201, description: 'Super admin created; signed in' })
  @ApiResponse({ status: 403, description: 'Super admin already exists' })
  bootstrap(@Body() dto: RegisterDto) {
    return this.authService.seedSuperAdmin(dto);
  }

  // --- User Management ---

  @Post('users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({ summary: 'Create a user with a specific role' })
  @ApiResponse({ status: 201, description: 'User created' })
  @ApiStandardErrors()
  createUser(@CurrentUser() admin: User, @Body() dto: CreateUserDto) {
    return this.adminService.createUser(admin, dto);
  }

  @Get('users')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({
    summary: 'Paginated user list, filterable by role/isActive/search',
  })
  @ApiResponse({ status: 200, description: 'Paginated users' })
  @ApiStandardErrors()
  listUsers(@Query() query: ListUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Get('users/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({ summary: 'Full admin user detail (email included)' })
  @ApiResponse({ status: 200, description: 'User detail' })
  @ApiStandardErrors()
  getUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.adminService.getUser(id);
  }

  @Patch('users/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({
    summary: 'Patch user (name/phone/role/isActive/password)',
  })
  @ApiResponse({ status: 200, description: 'Updated' })
  @ApiStandardErrors()
  updateUser(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateUserDto,
  ) {
    return this.adminService.updateUser(id, dto);
  }

  // --- Building Management ---

  @Post('buildings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({ summary: 'Create a building and assign owner/maintainer' })
  @ApiResponse({ status: 201, description: 'Building created' })
  @ApiStandardErrors()
  createBuilding(
    @CurrentUser() admin: User,
    @Body() dto: AdminCreateBuildingDto,
  ) {
    return this.adminService.createBuilding(admin, dto);
  }

  @Get('buildings')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({ summary: 'Paginated list of all buildings' })
  @ApiResponse({ status: 200, description: 'Paginated buildings' })
  @ApiStandardErrors()
  listBuildings(@Query() query: PaginationQueryDto) {
    return this.adminService.listBuildings(query);
  }

  @Patch('buildings/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({ summary: 'Patch a building' })
  @ApiResponse({ status: 200, description: 'Updated' })
  @ApiStandardErrors()
  updateBuilding(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AdminUpdateBuildingDto,
  ) {
    return this.adminService.updateBuilding(id, dto);
  }

  // --- Unit + tenant assignment (moved under /admin/*) ---

  @Post('buildings/:id/units')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({ summary: 'Add a unit to a building' })
  @ApiResponse({ status: 201, description: 'Unit created' })
  @ApiStandardErrors()
  addUnit(
    @Param('id', ParseUUIDPipe) buildingId: string,
    @CurrentUser() admin: User,
    @Body() dto: CreateUnitDto,
  ) {
    return this.adminService.addUnitForBuilding(buildingId, admin, dto);
  }

  @Post('units/:id/tenant')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({ summary: 'Assign (or re-assign) a tenant to a unit' })
  @ApiResponse({ status: 201, description: 'Assigned' })
  @ApiStandardErrors()
  assignTenantToUnit(
    @Param('id', ParseUUIDPipe) unitId: string,
    @CurrentUser() admin: User,
    @Body() dto: AssignTenantToUnitDto,
  ) {
    return this.adminService.assignTenantToUnit(
      unitId,
      admin,
      dto.tenantId,
      dto.isPrimary,
    );
  }

  @Delete('units/:id/tenant/:tenantId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN)
  @ApiBearerAuth('bearerAuth')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a tenant from a unit (idempotent)' })
  @ApiResponse({ status: 204, description: 'Removed (or did not exist)' })
  @ApiStandardErrors()
  async removeTenantFromUnit(
    @Param('id', ParseUUIDPipe) unitId: string,
    @Param('tenantId', ParseUUIDPipe) tenantId: string,
    @CurrentUser() admin: User,
  ): Promise<void> {
    await this.adminService.removeTenantFromUnit(unitId, admin, tenantId);
  }
}
