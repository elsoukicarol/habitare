import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  ParseUUIDPipe,
  NotFoundException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ExpensesService } from './expenses.service';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { FlagExpenseDto } from './dto/flag-expense.dto';
import {
  ExpenseSummaryQueryDto,
  ListExpensesQueryDto,
} from './dto/list-expenses.query.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums';
import { User } from '../users/entities/user.entity';
import {
  IMAGE_OR_DOCUMENT_MIME_TYPES,
  multerOptions,
} from '../../common/upload/multer-options';
import { AttachmentsService } from '../../common/attachments/attachments.service';
import {
  AttachmentEntityType,
  AttachmentKind,
} from '../../common/attachments/attachment-kind.enum';
import { ApiStandardErrors } from '../../common/decorators/api-standard-errors.decorator';

@ApiTags('Expenses')
@ApiBearerAuth('bearerAuth')
@Controller('expenses')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ExpensesController {
  constructor(
    private readonly expensesService: ExpensesService,
    private readonly attachmentsService: AttachmentsService,
  ) {}

  @Get()
  @Roles(Role.MAINTAINER, Role.LANDLORD, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'List expenses in caller scope, with filters' })
  @ApiResponse({ status: 200, description: 'Paginated expenses' })
  @ApiStandardErrors()
  list(@CurrentUser() user: User, @Query() query: ListExpensesQueryDto) {
    return this.expensesService.list(user, query);
  }

  @Get('summary')
  @Roles(Role.MAINTAINER, Role.LANDLORD, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Category breakdown + totals for a period' })
  @ApiResponse({ status: 200, description: 'Summary' })
  @ApiStandardErrors()
  summary(@CurrentUser() user: User, @Query() query: ExpenseSummaryQueryDto) {
    return this.expensesService.summary(user, query);
  }

  @Post()
  @Roles(Role.MAINTAINER)
  @UseInterceptors(FileInterceptor('receipt', multerOptions(IMAGE_OR_DOCUMENT_MIME_TYPES)))
  @ApiOperation({ summary: 'Log a new expense (maintainer only)' })
  @ApiResponse({ status: 201, description: 'Expense logged' })
  @ApiStandardErrors()
  create(
    @CurrentUser() user: User,
    @Body() dto: CreateExpenseDto,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.expensesService.create(user, dto, file);
  }

  @Get(':id')
  @Roles(Role.MAINTAINER, Role.LANDLORD)
  @ApiOperation({ summary: 'Expense detail' })
  @ApiResponse({ status: 200, description: 'Expense detail' })
  @ApiStandardErrors()
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.expensesService.findById(id, user);
  }

  @Get(':id/receipt')
  @Roles(Role.MAINTAINER, Role.LANDLORD)
  @ApiOperation({
    summary: 'Download / preview receipt (302 to presigned S3 URL)',
  })
  @ApiResponse({ status: 302, description: 'Redirect to presigned URL' })
  @ApiResponse({ status: 404, description: 'No receipt attached' })
  async getReceipt(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Res() res: Response,
  ) {
    // Ensure caller can access the expense.
    const expense = await this.expensesService.findById(id, user);
    const receipt = await this.attachmentsService.findOneByKind(
      AttachmentEntityType.EXPENSE,
      expense.id,
      AttachmentKind.EXPENSE_RECEIPT,
    );
    if (!receipt) {
      throw new NotFoundException('No receipt attached to this expense');
    }
    const url = await this.attachmentsService.getSignedUrl(receipt);
    res.redirect(302, url);
  }

  @Patch(':id')
  @Roles(Role.MAINTAINER)
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateExpenseDto,
  ) {
    return this.expensesService.update(id, user, dto);
  }

  @Post(':id/flag')
  @Roles(Role.LANDLORD)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Landlord flags an expense for admin review',
    description:
      'Write-only. No read endpoint exists until Release C (admin module).',
  })
  @ApiResponse({ status: 204, description: 'Flag recorded' })
  @ApiStandardErrors()
  async flag(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
    @Body() dto: FlagExpenseDto,
  ): Promise<void> {
    await this.expensesService.flag(id, user, dto);
  }
}
