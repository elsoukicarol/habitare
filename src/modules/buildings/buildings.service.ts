import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Building } from './entities/building.entity';
import { Unit } from './entities/unit.entity';
import { UnitTenant } from './entities/unit-tenant.entity';
import { CreateBuildingDto } from './dto/create-building.dto';
import { CreateUnitDto } from './dto/create-unit.dto';
import { UsersService } from '../users/users.service';
import { User } from '../users/entities/user.entity';
import { Role } from '../../common/enums';
import { assertCanAccessBuilding } from '../../common/tenancy/tenancy';

@Injectable()
export class BuildingsService {
  constructor(
    @InjectRepository(Building)
    private readonly buildingsRepository: Repository<Building>,
    @InjectRepository(Unit)
    private readonly unitsRepository: Repository<Unit>,
    @InjectRepository(UnitTenant)
    private readonly unitTenantsRepository: Repository<UnitTenant>,
    private readonly usersService: UsersService,
  ) {}

  async create(
    createdById: string,
    createBuildingDto: CreateBuildingDto,
  ): Promise<Building> {
    const building = this.buildingsRepository.create({
      ...createBuildingDto,
      createdById,
    });
    return this.buildingsRepository.save(building);
  }

  async findAllByOwner(ownerId: string): Promise<Building[]> {
    return this.buildingsRepository.find({
      where: { ownerId },
      relations: ['units', 'units.unitTenants', 'units.unitTenants.tenant', 'maintainer'],
    });
  }

  /**
   * Dashboard-optimized read: buildings + units + maintainer, plus
   * occupied-unit counts via a single grouped query instead of loading
   * every tenancy row. Avoids the buildings × units × tenants cartesian
   * fan-out of `findAllByOwner`.
   */
  async findAllByOwnerForDashboard(
    ownerId: string,
  ): Promise<Array<Building & { occupiedUnitCount: number }>> {
    const buildings = await this.buildingsRepository.find({
      where: { ownerId },
      relations: ['units', 'maintainer'],
    });

    const unitIds = buildings.flatMap((b) => b.units.map((u) => u.id));
    if (unitIds.length === 0) {
      return buildings.map((b) => Object.assign(b, { occupiedUnitCount: 0 }));
    }

    const occupancyRows = await this.unitTenantsRepository
      .createQueryBuilder('ut')
      .select('ut.unit_id', 'unitId')
      .addSelect('COUNT(*)', 'count')
      .where('ut.unit_id IN (:...ids)', { ids: unitIds })
      .groupBy('ut.unit_id')
      .getRawMany<{ unitId: string; count: string }>();

    const occupancyByUnit = new Map(
      occupancyRows.map((r) => [r.unitId, Number(r.count)]),
    );

    return buildings.map((b) => {
      const occupiedUnitCount = b.units.reduce(
        (n, u) => n + ((occupancyByUnit.get(u.id) ?? 0) > 0 ? 1 : 0),
        0,
      );
      return Object.assign(b, { occupiedUnitCount });
    });
  }

  async findAllByMaintainer(maintainerId: string): Promise<Building[]> {
    return this.buildingsRepository.find({
      where: { maintainerId },
      relations: ['units', 'units.unitTenants', 'units.unitTenants.tenant', 'owner'],
    });
  }

  async findAll(): Promise<Building[]> {
    return this.buildingsRepository.find({
      relations: ['units', 'units.unitTenants', 'units.unitTenants.tenant', 'owner', 'maintainer'],
    });
  }

  async findById(id: string, user?: User): Promise<Building> {
    const building = await this.buildingsRepository.findOne({
      where: { id },
      relations: ['units', 'units.unitTenants', 'units.unitTenants.tenant', 'owner', 'maintainer'],
    });
    if (!building) {
      throw new NotFoundException('Building not found');
    }
    if (user) {
      assertCanAccessBuilding(user, building);
    }
    return building;
  }

  async update(id: string, data: Partial<Building>): Promise<Building> {
    const building = await this.findById(id);
    Object.assign(building, data);
    return this.buildingsRepository.save(building);
  }

  async addUnit(
    buildingId: string,
    userId: string,
    createUnitDto: CreateUnitDto,
  ): Promise<Unit> {
    const building = await this.findById(buildingId);
    const user = await this.usersService.findById(userId);

    if (
      user.role !== Role.SUPER_ADMIN &&
      building.maintainerId !== userId
    ) {
      throw new ForbiddenException('You are not authorized to manage this building');
    }

    const unit = this.unitsRepository.create({
      ...createUnitDto,
      buildingId,
    });
    return this.unitsRepository.save(unit);
  }

  async assignTenant(
    buildingId: string,
    unitId: string,
    tenantId: string,
    userId: string,
    isPrimary?: boolean,
  ): Promise<UnitTenant> {
    const building = await this.findById(buildingId);
    const user = await this.usersService.findById(userId);

    if (
      user.role !== Role.SUPER_ADMIN &&
      building.maintainerId !== userId
    ) {
      throw new ForbiddenException('You are not authorized to manage this building');
    }

    const unit = await this.unitsRepository.findOne({
      where: { id: unitId, buildingId },
    });
    if (!unit) {
      throw new NotFoundException('Unit not found in this building');
    }

    const tenant = await this.usersService.findById(tenantId);
    if (tenant.role !== Role.TENANT) {
      throw new BadRequestException('User is not a tenant');
    }

    // A tenant can only be in one unit at a time
    const existingAssignment = await this.unitTenantsRepository.findOne({
      where: { tenantId },
    });
    if (existingAssignment) {
      throw new BadRequestException('Tenant is already assigned to a unit');
    }

    // Check if this is the first tenant in the unit — make them primary automatically
    const unitTenantCount = await this.unitTenantsRepository.count({
      where: { unitId },
    });
    const shouldBePrimary = isPrimary ?? unitTenantCount === 0;

    // If marking as primary, unset existing primary for this unit
    if (shouldBePrimary) {
      await this.unitTenantsRepository.update({ unitId, isPrimary: true }, { isPrimary: false });
    }

    const unitTenant = this.unitTenantsRepository.create({
      unitId,
      tenantId,
      isPrimary: shouldBePrimary,
    });

    return this.unitTenantsRepository.save(unitTenant);
  }

  async removeTenant(
    buildingId: string,
    unitId: string,
    tenantId: string,
    userId: string,
  ): Promise<void> {
    const building = await this.findById(buildingId);
    const user = await this.usersService.findById(userId);

    if (
      user.role !== Role.SUPER_ADMIN &&
      building.maintainerId !== userId
    ) {
      throw new ForbiddenException('You are not authorized to manage this building');
    }

    const unitTenant = await this.unitTenantsRepository.findOne({
      where: { unitId, tenantId },
    });
    if (!unitTenant) {
      throw new NotFoundException('Tenant is not assigned to this unit');
    }

    await this.unitTenantsRepository.remove(unitTenant);
  }

  async updateUnit(unitId: string, data: Partial<Unit>): Promise<Unit> {
    const unit = await this.unitsRepository.findOne({ where: { id: unitId } });
    if (!unit) {
      throw new NotFoundException('Unit not found');
    }
    Object.assign(unit, data);
    return this.unitsRepository.save(unit);
  }

  async findUnitByTenant(tenantId: string): Promise<Unit | null> {
    const unitTenant = await this.unitTenantsRepository.findOne({
      where: { tenantId },
      relations: ['unit', 'unit.building', 'unit.building.maintainer'],
    });
    return unitTenant?.unit ?? null;
  }

  async findTenantsByBuilding(buildingId: string): Promise<UnitTenant[]> {
    return this.unitTenantsRepository.find({
      where: { unit: { buildingId } },
      relations: ['unit', 'tenant'],
    });
  }
}
