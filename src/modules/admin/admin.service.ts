import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ILike, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../users/users.service';
import { BuildingsService } from '../buildings/buildings.service';
import { CreateUserDto } from './dto/create-user.dto';
import { AdminUpdateUserDto } from './dto/update-user.dto';
import { AdminCreateBuildingDto } from './dto/create-building.dto';
import { AdminUpdateBuildingDto } from './dto/update-building.dto';
import { ListUsersQueryDto } from './dto/list-users.query.dto';
import { User } from '../users/entities/user.entity';
import { Building } from '../buildings/entities/building.entity';
import { Unit } from '../buildings/entities/unit.entity';
import { Role } from '../../common/enums';
import {
  paginate,
  Paginated,
  PaginationQueryDto,
} from '../../common/pagination/pagination-query.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly usersService: UsersService,
    private readonly buildingsService: BuildingsService,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    @InjectRepository(Building)
    private readonly buildingsRepo: Repository<Building>,
    @InjectRepository(Unit)
    private readonly unitsRepo: Repository<Unit>,
  ) {}

  // --- User Management ---

  async createUser(admin: User, dto: CreateUserDto) {
    const existing = await this.usersService.findByEmail(dto.email);
    if (existing) {
      throw new BadRequestException('Email already registered');
    }

    const hashedPassword = await bcrypt.hash(dto.password, 10);

    const user = await this.usersService.create({
      ...dto,
      password: hashedPassword,
      invitedById: admin.id,
    });

    const { password: _, ...result } = user;
    return result;
  }

  async listUsers(query: ListUsersQueryDto): Promise<Paginated<Omit<User, 'password'>>> {
    const qb = this.usersRepo
      .createQueryBuilder('u')
      .orderBy('u.createdAt', 'DESC');

    if (query.role) {
      qb.andWhere('u.role = :role', { role: query.role });
    }
    if (query.isActive !== undefined) {
      qb.andWhere('u.isActive = :active', { active: query.isActive });
    }
    if (query.search) {
      qb.andWhere('(u.name ILIKE :q OR u.email ILIKE :q)', {
        q: `%${query.search}%`,
      });
    }

    const [rows, total] = await qb
      .skip((query.page - 1) * query.limit)
      .take(query.limit)
      .getManyAndCount();

    const data = rows.map(({ password: _, ...u }) => u);
    return paginate(data, total, query.page, query.limit);
  }

  async getUser(id: string) {
    const user = await this.usersService.findById(id);
    const { password: _, ...result } = user;
    return result;
  }

  async updateUser(id: string, dto: AdminUpdateUserDto) {
    if (dto.password) {
      dto.password = await bcrypt.hash(dto.password, 10);
    }

    const user = await this.usersService.update(id, dto as any);
    const { password: _, ...result } = user;
    return result;
  }

  // --- Building Management ---

  async createBuilding(admin: User, dto: AdminCreateBuildingDto) {
    // Validate owner exists and has OWNER role
    const owner = await this.usersService.findById(dto.ownerId);
    if (owner.role !== Role.LANDLORD) {
      throw new BadRequestException('Specified owner does not have the OWNER role');
    }

    if (dto.maintainerId) {
      const maintainer = await this.usersService.findById(dto.maintainerId);
      if (maintainer.role !== Role.MAINTAINER) {
        throw new BadRequestException('Specified maintainer does not have the MAINTAINER role');
      }
    }

    const building = await this.buildingsService.create(admin.id, {
      name: dto.name,
      country: dto.country,
      city: dto.city,
      address: dto.address,
      ownerId: dto.ownerId,
      maintainerId: dto.maintainerId || null,
    } as any);

    return building;
  }

  async listBuildings(query: PaginationQueryDto): Promise<Paginated<Building>> {
    const [rows, total] = await this.buildingsRepo.findAndCount({
      order: { createdAt: 'DESC' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
    return paginate(rows, total, query.page, query.limit);
  }

  // --- Unit/tenant assignment (moved from /buildings nested routes) ---

  async addUnitForBuilding(buildingId: string, admin: User, dto: any) {
    return this.buildingsService.addUnit(buildingId, admin.id, dto);
  }

  async assignTenantToUnit(
    unitId: string,
    admin: User,
    tenantId: string,
    isPrimary?: boolean,
  ) {
    const unit = await this.unitsRepo.findOne({ where: { id: unitId } });
    if (!unit) {
      throw new NotFoundException('Unit not found');
    }
    return this.buildingsService.assignTenant(
      unit.buildingId,
      unitId,
      tenantId,
      admin.id,
      isPrimary,
    );
  }

  async removeTenantFromUnit(unitId: string, admin: User, tenantId: string) {
    const unit = await this.unitsRepo.findOne({ where: { id: unitId } });
    if (!unit) {
      throw new NotFoundException('Unit not found');
    }
    return this.buildingsService.removeTenant(
      unit.buildingId,
      unitId,
      tenantId,
      admin.id,
    );
  }

  async updateBuilding(id: string, dto: AdminUpdateBuildingDto) {
    if (dto.ownerId) {
      const owner = await this.usersService.findById(dto.ownerId);
      if (owner.role !== Role.LANDLORD) {
        throw new BadRequestException('Specified owner does not have the OWNER role');
      }
    }

    if (dto.maintainerId) {
      const maintainer = await this.usersService.findById(dto.maintainerId);
      if (maintainer.role !== Role.MAINTAINER) {
        throw new BadRequestException('Specified maintainer does not have the MAINTAINER role');
      }
    }

    return this.buildingsService.update(id, dto as any);
  }
}
