import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { PushNotificationService } from './push-notification.service';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { ApiStandardErrors } from '../../common/decorators/api-standard-errors.decorator';

@ApiTags('Devices')
@ApiBearerAuth('bearerAuth')
@Controller('devices')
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
  @ApiOperation({
    summary: "Unregister one of the caller's push tokens (idempotent)",
    description:
      'Only removes the token if it is registered to the caller. Returns 204 either way.',
  })
  @ApiResponse({
    status: 204,
    description: 'Token removed (or not registered to the caller)',
  })
  @ApiResponse({ status: 401, description: 'Missing or invalid credentials' })
  async unregister(
    @CurrentUser() user: User,
    @Param('token') token: string,
  ): Promise<void> {
    await this.pushService.unregisterDevice(user.id, token);
  }
}
