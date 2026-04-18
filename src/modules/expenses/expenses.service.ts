import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Expense } from './entities/expense.entity';
import { ExpenseFlag } from './entities/expense-flag.entity';
import { CreateExpenseDto } from './dto/create-expense.dto';
import { UpdateExpenseDto } from './dto/update-expense.dto';
import { FlagExpenseDto } from './dto/flag-expense.dto';
import { BuildingsService } from '../buildings/buildings.service';
import { User } from '../users/entities/user.entity';
import { assertCanAccessBuilding, assertCanAccessExpense } from '../../common/tenancy/tenancy';
import {
  paginate,
  Paginated,
  PaginationQueryDto,
} from '../../common/pagination/pagination-query.dto';
import { AttachmentsService } from '../../common/attachments/attachments.service';
import {
  AttachmentEntityType,
  AttachmentKind,
} from '../../common/attachments/attachment-kind.enum';
import { Role } from '../../common/enums';
import {
  ExpenseSummaryQueryDto,
  ListExpensesQueryDto,
} from './dto/list-expenses.query.dto';

const SORT_FIELDS = new Set(['date', 'amount', 'category']);
function parseSort(input: string | undefined): { field: string; direction: 'ASC' | 'DESC' } {
  if (!input) return { field: 'date', direction: 'DESC' };
  const [rawField, rawDir] = input.split(':');
  const field = SORT_FIELDS.has(rawField) ? rawField : 'date';
  const direction = rawDir?.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  return { field, direction };
}

function emptySummary(from: string, to: string) {
  return {
    totalAmount: 0,
    currency: 'EUR',
    entryCount: 0,
    topCategory: null,
    byCategory: [],
    from,
    to,
  };
}

@Injectable()
export class ExpensesService {
  constructor(
    @InjectRepository(Expense)
    private readonly expensesRepository: Repository<Expense>,
    @InjectRepository(ExpenseFlag)
    private readonly flagsRepository: Repository<ExpenseFlag>,
    private readonly buildingsService: BuildingsService,
    private readonly attachmentsService: AttachmentsService,
  ) {}

  async create(
    user: User,
    dto: CreateExpenseDto,
    receiptFile?: Express.Multer.File,
  ): Promise<Expense> {
    const building = await this.buildingsService.findById(dto.buildingId);

    if (building.maintainerId !== user.id) {
      throw new ForbiddenException('You are not authorized to log expenses for this building');
    }

    const expense = await this.expensesRepository.save(
      this.expensesRepository.create({ ...dto, recordedById: user.id }),
    );

    if (receiptFile) {
      const s3Key = this.attachmentsService.buildKey(
        expense.id,
        AttachmentKind.EXPENSE_RECEIPT,
        receiptFile.originalname,
      );
      await this.attachmentsService.uploadFile(
        receiptFile.buffer,
        receiptFile.mimetype,
        s3Key,
      );
      await this.attachmentsService.persist({
        entityType: AttachmentEntityType.EXPENSE,
        entityId: expense.id,
        kind: AttachmentKind.EXPENSE_RECEIPT,
        filename: receiptFile.originalname,
        contentType: receiptFile.mimetype,
        sizeBytes: receiptFile.size,
        s3Key,
      });
    }

    return expense;
  }

  async findById(id: string, user?: User): Promise<Expense> {
    const expense = await this.expensesRepository.findOne({
      where: { id },
      relations: ['building', 'recordedBy', 'request'],
    });
    if (!expense) {
      throw new NotFoundException('Expense not found');
    }
    if (user) {
      assertCanAccessExpense(user, expense);
    }
    return expense;
  }

  async update(id: string, user: User, dto: UpdateExpenseDto): Promise<Expense> {
    const expense = await this.findById(id);

    if (expense.recordedById !== user.id) {
      throw new ForbiddenException('You can only update expenses you recorded');
    }

    Object.assign(expense, dto);
    return this.expensesRepository.save(expense);
  }

  /**
   * Flat scope-aware list. Landlord sees expenses for their buildings;
   * maintainer sees expenses for their assigned buildings. Optional
   * buildingId/category/from/to filters apply on top.
   */
  async list(
    user: User,
    query: ListExpensesQueryDto,
  ): Promise<Paginated<Expense>> {
    const scopeIds = await this.resolveScopedBuildingIds(user);
    // Narrow to a single building if the caller asked for one, but verify
    // it's within their scope.
    let buildingIds = scopeIds;
    if (query.buildingId) {
      if (!scopeIds.includes(query.buildingId)) {
        // Return empty rather than 404 — same enumeration protection as
        // assertCanAccessBuilding uses.
        return paginate([], 0, query.page, query.limit);
      }
      buildingIds = [query.buildingId];
    }
    if (buildingIds.length === 0) {
      return paginate([], 0, query.page, query.limit);
    }

    const qb = this.expensesRepository
      .createQueryBuilder('e')
      .leftJoinAndSelect('e.recordedBy', 'recordedBy')
      .leftJoinAndSelect('e.request', 'request')
      .where('e.building_id IN (:...ids)', { ids: buildingIds });

    if (query.category) {
      qb.andWhere('e.category = :category', { category: query.category });
    }
    if (query.from) {
      qb.andWhere('e.date >= :from', { from: query.from });
    }
    if (query.to) {
      qb.andWhere('e.date <= :to', { to: query.to });
    }

    const { field, direction } = parseSort(query.sort);
    qb.orderBy(`e.${field}`, direction);

    const [data, total] = await qb
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    return paginate(data, total, query.page, query.limit);
  }

  async summary(user: User, query: ExpenseSummaryQueryDto) {
    const scopeIds = await this.resolveScopedBuildingIds(user);
    let buildingIds = scopeIds;
    if (query.buildingId) {
      if (!scopeIds.includes(query.buildingId)) {
        return emptySummary(query.from, query.to);
      }
      buildingIds = [query.buildingId];
    }
    if (buildingIds.length === 0) {
      return emptySummary(query.from, query.to);
    }

    const rows = await this.expensesRepository
      .createQueryBuilder('e')
      .select('e.category', 'category')
      .addSelect('SUM(e.amount)', 'amount')
      .addSelect('COUNT(*)', 'count')
      .where('e.building_id IN (:...ids)', { ids: buildingIds })
      .andWhere('e.date >= :from', { from: query.from })
      .andWhere('e.date <= :to', { to: query.to })
      .groupBy('e.category')
      .getRawMany<{ category: string; amount: string; count: string }>();

    let totalAmount = 0;
    let entryCount = 0;
    const byCategory: Array<{ category: string; amount: number; entryCount: number }> = [];
    for (const row of rows) {
      const amount = Number(row.amount);
      const count = Number(row.count);
      totalAmount += amount;
      entryCount += count;
      byCategory.push({ category: row.category, amount, entryCount: count });
    }
    byCategory.sort((a, b) => b.amount - a.amount);
    return {
      totalAmount,
      currency: 'EUR',
      entryCount,
      topCategory: byCategory[0]?.category ?? null,
      byCategory,
      from: query.from,
      to: query.to,
    };
  }

  private async resolveScopedBuildingIds(user: User): Promise<string[]> {
    if (user.role === Role.SUPER_ADMIN) {
      const all = await this.buildingsService.findAll();
      return all.map((b) => b.id);
    }
    if (user.role === Role.LANDLORD) {
      const owned = await this.buildingsService.findAllByOwner(user.id);
      return owned.map((b) => b.id);
    }
    if (user.role === Role.MAINTAINER) {
      const assigned = await this.buildingsService.findAllByMaintainer(user.id);
      return assigned.map((b) => b.id);
    }
    return [];
  }

  /**
   * Batched variant: one grouped query across all requested buildings.
   * Caller is expected to have already authorized access to each building_id.
   */
  async getSummariesByBuildings(
    buildingIds: string[],
  ): Promise<Record<string, { totalAmount: number; byCategory: Record<string, number>; count: number }>> {
    const empty = { totalAmount: 0, byCategory: {}, count: 0 };
    const result: Record<string, typeof empty> = {};
    for (const id of buildingIds) {
      result[id] = { totalAmount: 0, byCategory: {}, count: 0 };
    }

    if (buildingIds.length === 0) return result;

    const rows = await this.expensesRepository
      .createQueryBuilder('e')
      .select('e.building_id', 'buildingId')
      .addSelect('e.category', 'category')
      .addSelect('SUM(e.amount)', 'amount')
      .addSelect('COUNT(*)', 'count')
      .where('e.building_id IN (:...ids)', { ids: buildingIds })
      .groupBy('e.building_id')
      .addGroupBy('e.category')
      .getRawMany<{ buildingId: string; category: string; amount: string; count: string }>();

    for (const row of rows) {
      const bucket = result[row.buildingId];
      if (!bucket) continue;
      const amount = Number(row.amount);
      const count = Number(row.count);
      bucket.totalAmount += amount;
      bucket.byCategory[row.category] = (bucket.byCategory[row.category] ?? 0) + amount;
      bucket.count += count;
    }

    return result;
  }

  /**
   * Write-only in Release A. Landlord flags an expense for admin review.
   * The expense's building must belong to the landlord. No admin read
   * endpoint exists yet — that's Release C.
   */
  async flag(id: string, user: User, dto: FlagExpenseDto): Promise<void> {
    if (user.role !== Role.LANDLORD) {
      throw new ForbiddenException('Only landlords can flag expenses');
    }
    // findById with the user enforces tenancy — throws NotFound if the
    // landlord doesn't own the building on this expense.
    const expense = await this.findById(id, user);
    if (expense.building?.ownerId !== user.id) {
      throw new ForbiddenException('You do not own the building on this expense');
    }
    await this.flagsRepository.save(
      this.flagsRepository.create({
        expenseId: expense.id,
        flaggedById: user.id,
        reason: dto.reason,
        notes: dto.notes ?? null,
      }),
    );
  }
}
