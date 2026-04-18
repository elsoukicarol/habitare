import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PushNotificationService } from './push-notification.service';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { ApiStandardErrors } from '../../common/decorators/api-standard-errors.decorator';

@ApiTags('Devices')
@ApiBearerAuth('bearerAuth')
@Controller('devices')
@UseGuards(JwtAuthGuard)
export class DevicesController {
  constructor(private readonly pushService: PushNotificationService) {}

  @Post()
  @ApiOperation({
    summary: 'Register a push-notification token (idempotent upsert)',
    description:
      'Returns 201 on first registration, 200 when an existing token is refreshed (possibly re-associated with a different user).',
  })
  @ApiResponse({ status: 200, description: 'Token refreshed' })
  @ApiResponse({ status: 201, description: 'Token registered' })
  @ApiStandardErrors()
  async register(
    @CurrentUser() user: User,
    @Body() dto: RegisterDeviceDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { device, created } = await this.pushService.registerDevice(
      user.id,
      dto.token,
      dto.platform,
    );
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return device;
  }

  @Delete(':token')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Unregister a push token (idempotent)' })
  @ApiResponse({ status: 204, description: 'Token removed (or did not exist)' })
  async unregister(@Param('token') token: string): Promise<void> {
    await this.pushService.unregisterDevice(token);
  }
}
