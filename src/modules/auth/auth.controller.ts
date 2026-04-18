import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { UpdateMeDto } from './dto/update-me.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { User } from '../users/entities/user.entity';
import { ApiStandardErrors } from '../../common/decorators/api-standard-errors.decorator';

@ApiTags('Auth')
@Controller('auth')
@Throttle({ auth: { limit: 10, ttl: 60000 } })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @ApiOperation({ summary: 'Sign in' })
  @ApiResponse({ status: 200, description: 'Authenticated; returns { token, user }' })
  @ApiResponse({ status: 401, description: 'Invalid credentials' })
  @ApiResponse({ status: 423, description: 'Account locked (too many failed attempts)' })
  login(@Body() loginDto: LoginDto) {
    return this.authService.login(loginDto);
  }

  @Post('refresh')
  @ApiOperation({
    summary: 'Exchange a refresh token for a new access+refresh pair',
    description: 'Legacy endpoint retained for clients that still rely on refresh rotation. Not part of Release A spec.',
  })
  @ApiResponse({ status: 200, description: 'New tokens issued' })
  @ApiResponse({ status: 401, description: 'Invalid refresh token' })
  refresh(@Body('refreshToken') refreshToken: string) {
    return this.authService.refreshToken(refreshToken);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({
    summary: 'Sign out (revoke current session)',
    description:
      'Invalidates the current JWT / session. Client should also unregister its push device token before calling this — see `DELETE /devices/{token}`.',
  })
  @ApiResponse({ status: 204, description: 'Signed out' })
  @ApiResponse({ status: 401, description: 'Missing or invalid credentials' })
  async logout(): Promise<void> {
    await this.authService.logout();
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({
    summary: 'Get current user with nested scope data',
    description:
      'Returns the authenticated user with role-specific context (tenantContext | maintainerContext | landlordContext).',
  })
  @ApiResponse({ status: 200, description: 'Current user' })
  @ApiStandardErrors()
  me(@CurrentUser() user: User) {
    return this.authService.buildCurrentUser(user);
  }

  @Patch('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth('bearerAuth')
  @ApiOperation({
    summary: 'Update own profile',
    description:
      'Partial update of name, language, or notification preferences. Password changes happen via the forgot-password/reset-password flow.',
  })
  @ApiResponse({ status: 200, description: 'Updated' })
  @ApiStandardErrors()
  updateMe(@CurrentUser() user: User, @Body() dto: UpdateMeDto) {
    return this.authService.updateMe(user.id, dto);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Trigger password-reset email',
    description:
      'Always returns 204 regardless of whether the email exists (to avoid account enumeration). Server sends an email with a reset link if the address matches a user.',
  })
  @ApiResponse({ status: 204, description: 'Request accepted (does not confirm existence)' })
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    await this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Complete password reset with a token',
    description:
      'Consumes the token sent via email and sets a new password. Tokens expire one hour after issue.',
  })
  @ApiResponse({ status: 204, description: 'Password updated' })
  @ApiResponse({ status: 400, description: 'Invalid, used, or expired token' })
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    await this.authService.resetPassword(dto);
  }
}
