import {
  Controller,
  Get,
  Param,
  UseGuards,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { BuildingsService } from './buildings.service';
import {
  toBuildingDetailView,
  toBuildingView,
  toUnitView,
} from './dto/building-view.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums';
import { User } from '../users/entities/user.entity';
import { ApiStandardErrors } from '../../common/decorators/api-standard-errors.decorator';

@ApiTags('Buildings')
@ApiBearerAuth('bearerAuth')
@Controller('buildings')
@UseGuards(JwtAuthGuard, RolesGuard)
export class BuildingsController {
  constructor(private readonly buildingsService: BuildingsService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.LANDLORD, Role.MAINTAINER)
  @ApiOperation({ summary: 'List buildings in caller scope' })
  @ApiResponse({ status: 200, description: 'Buildings in scope' })
  @ApiStandardErrors()
  async findAll(@CurrentUser() user: User) {
    const buildings =
      user.role === Role.SUPER_ADMIN
        ? await this.buildingsService.findAll()
        : user.role === Role.LANDLORD
          ? await this.buildingsService.findAllByOwner(user.id)
          : user.role === Role.MAINTAINER
            ? await this.buildingsService.findAllByMaintainer(user.id)
            : [];
    return buildings.map((b) => toBuildingView(b));
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.LANDLORD, Role.MAINTAINER)
  @ApiOperation({
    summary: 'Building detail with nested units + maintainer + stats',
  })
  @ApiResponse({ status: 200, description: 'Building detail' })
  @ApiStandardErrors()
  async findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    const building = await this.buildingsService.findById(id, user);
    // monthlyExpenses wiring deferred to Phase 3b — stubbed zero.
    return toBuildingDetailView(building, 0);
  }

  @Get(':id/units')
  @Roles(Role.SUPER_ADMIN, Role.LANDLORD, Role.MAINTAINER)
  @ApiOperation({ summary: 'List units in a building' })
  @ApiResponse({ status: 200, description: 'Units' })
  @ApiStandardErrors()
  async listUnitsForBuilding(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ) {
    const building = await this.buildingsService.findById(id, user);
    const units = building.units ?? [];
    return units.map((u) => toUnitView(u, u.unitTenants));
  }

}
