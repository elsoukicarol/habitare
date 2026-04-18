import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '../src/modules/users/entities/user.entity';
import { Building } from '../src/modules/buildings/entities/building.entity';
import { Unit } from '../src/modules/buildings/entities/unit.entity';
import { UnitTenant } from '../src/modules/buildings/entities/unit-tenant.entity';
import { MaintenanceRequest } from '../src/modules/requests/entities/maintenance-request.entity';
import {
  Role,
  RequestCategory,
  RequestPriority,
  RequestStatus,
} from '../src/common/enums';

let userCounter = 0;
const uniqueEmail = (prefix: string) => `${prefix}-${++userCounter}-${Date.now()}@test.local`;

export const TEST_USER_PASSWORD = 'password123';

export async function createUser(
  ds: DataSource,
  overrides: Partial<User> = {},
): Promise<User> {
  const repo = ds.getRepository(User);
  const user = repo.create({
    email: overrides.email ?? uniqueEmail('user'),
    password: overrides.password ?? (await bcrypt.hash(TEST_USER_PASSWORD, 4)),
    name: overrides.name ?? 'Test User',
    role: overrides.role ?? Role.TENANT,
    isActive: overrides.isActive ?? true,
    ...overrides,
  });
  return repo.save(user);
}

export async function createBuilding(
  ds: DataSource,
  opts: { ownerId: string; maintainerId?: string | null; createdById: string },
): Promise<Building> {
  const repo = ds.getRepository(Building);
  return repo.save(
    repo.create({
      name: 'Test Building',
      country: 'ES',
      city: 'Madrid',
      address: '1 Test St',
      ownerId: opts.ownerId,
      maintainerId: opts.maintainerId ?? null,
      createdById: opts.createdById,
    }),
  );
}

export async function createUnit(
  ds: DataSource,
  opts: { buildingId: string; unitNumber?: string },
): Promise<Unit> {
  const repo = ds.getRepository(Unit);
  return repo.save(
    repo.create({
      buildingId: opts.buildingId,
      unitNumber: opts.unitNumber ?? '1A',
      floor: 1,
    }),
  );
}

export async function assignTenant(
  ds: DataSource,
  opts: { unitId: string; tenantId: string; isPrimary?: boolean },
): Promise<UnitTenant> {
  const repo = ds.getRepository(UnitTenant);
  return repo.save(
    repo.create({
      unitId: opts.unitId,
      tenantId: opts.tenantId,
      isPrimary: opts.isPrimary ?? true,
    }),
  );
}

export async function createRequest(
  ds: DataSource,
  opts: { unitId: string; tenantId: string; status?: RequestStatus },
): Promise<MaintenanceRequest> {
  const repo = ds.getRepository(MaintenanceRequest);
  const [{ next }] = await ds.query<{ next: string }[]>(
    "SELECT nextval('maintenance_request_ref_seq') AS next",
  );
  return repo.save(
    repo.create({
      referenceId: `REQ-${String(next).padStart(3, '0')}`,
      unitId: opts.unitId,
      tenantId: opts.tenantId,
      title: 'Leaky faucet',
      description: 'The kitchen faucet drips continuously.',
      category: RequestCategory.PLUMBING,
      priority: RequestPriority.MEDIUM,
      status: opts.status ?? RequestStatus.OPEN,
    }),
  );
}

/**
 * Build a whole building/unit/tenant/maintainer/request tree in one go.
 * Returns references so tests can drive the scheduling state machine.
 */
export async function buildScenario(ds: DataSource) {
  const owner = await createUser(ds, { role: Role.LANDLORD });
  const maintainer = await createUser(ds, { role: Role.MAINTAINER });
  const tenant = await createUser(ds, { role: Role.TENANT });

  const building = await createBuilding(ds, {
    ownerId: owner.id,
    maintainerId: maintainer.id,
    createdById: owner.id,
  });
  const unit = await createUnit(ds, { buildingId: building.id });
  await assignTenant(ds, { unitId: unit.id, tenantId: tenant.id });

  const request = await createRequest(ds, {
    unitId: unit.id,
    tenantId: tenant.id,
  });

  return { owner, maintainer, tenant, building, unit, request };
}
