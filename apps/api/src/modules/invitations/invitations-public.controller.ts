import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  forwardRef,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { InvitationsService } from './invitations.service';
import { AcceptInvitationDto } from './dto/accept-invitation.dto';
import { AuthService } from '../auth/auth.service';
import { Public } from '../../common/decorators/public.decorator';
import { AuthThrottle } from '../../common/throttle/auth-throttle';

@ApiTags('Invitations')
@Public()
@AuthThrottle()
@Controller('invitations/by-token')
export class InvitationsPublicController {
  constructor(
    private readonly invitationsService: InvitationsService,
    @Inject(forwardRef(() => AuthService))
    private readonly authService: AuthService,
    private readonly jwtService: JwtService,
  ) {}

  @Get(':token')
  @ApiOperation({
    summary: 'Fetch invitation details by email-link token (public)',
  })
  @ApiResponse({ status: 200, description: 'Invitation is valid' })
  @ApiResponse({ status: 400, description: 'Invitation expired / used / revoked' })
  @ApiResponse({ status: 404, description: 'Not found' })
  getByToken(@Param('token') token: string) {
    return this.invitationsService.getPublicByToken(token);
  }

  @Post(':token/accept')
  @ApiOperation({
    summary: 'Accept an invitation; creates the account and signs the user in',
  })
  @ApiResponse({
    status: 201,
    description: 'Account created; returns { token, user }',
  })
  async accept(
    @Param('token') token: string,
    @Body() dto: AcceptInvitationDto,
  ) {
    const user = await this.invitationsService.acceptByToken(token, dto);
    const accessToken = this.jwtService.sign({
      sub: user.id,
      email: user.email,
      role: user.role.toLowerCase(),
    });
    const currentUser = await this.authService.buildCurrentUser(user);
    return { token: accessToken, user: currentUser };
  }
}
