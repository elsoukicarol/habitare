import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { OwnerService } from './owner.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums';
import { User } from '../users/entities/user.entity';
import { ApiStandardErrors } from '../../common/decorators/api-standard-errors.decorator';

@ApiTags('Portfolio')
@ApiBearerAuth('bearerAuth')
@Controller('portfolio')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.LANDLORD)
export class OwnerController {
  constructor(private readonly ownerService: OwnerService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Aggregated landlord dashboard' })
  @ApiResponse({ status: 200, description: 'Dashboard' })
  @ApiStandardErrors()
  getDashboard(@CurrentUser() user: User) {
    return this.ownerService.getDashboard(user);
  }
}
