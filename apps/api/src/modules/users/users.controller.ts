import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums';
import { User } from './entities/user.entity';
import { toUserPublicView } from './dto/user-public.dto';
import { ApiStandardErrors } from '../../common/decorators/api-standard-errors.decorator';

@ApiTags('Users')
@Controller('users')
@ApiBearerAuth('bearerAuth')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get(':id')
  @Roles(Role.TENANT, Role.MAINTAINER, Role.SUPER_ADMIN)
  @ApiOperation({
    summary: 'Get sparse public profile of another user',
    description:
      'Returns id, name, role, and email — email is only included when the caller is a SUPER_ADMIN.',
  })
  @ApiResponse({ status: 200, description: 'User public info' })
  @ApiStandardErrors()
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() caller: User,
  ) {
    const user = await this.usersService.findById(id);
    const includeEmail = caller.role === Role.SUPER_ADMIN;
    return toUserPublicView(user, { includeEmail, email: user.email });
  }
}
