import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { createDbTestApp, resetDatabase } from './db-test-app';
import { createUser, createBuilding, createUnit } from './fixtures';
import { AdminService } from '../src/modules/admin/admin.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { User } from '../src/modules/users/entities/user.entity';
import { UnitTenant } from '../src/modules/buildings/entities/unit-tenant.entity';
import { Role } from '../src/common/enums';

describe('Phase 7 admin (integration, real DB)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let admin: AdminService;
  let auth: AuthService;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    admin = app.get(AdminService);
    auth = app.get(AuthService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  describe('bootstrap (seedSuperAdmin)', () => {
    it('creates the first super admin; subsequent calls are forbidden', async () => {
      const first = await auth.seedSuperAdmin({
        email: 'root@example.test',
        password: 'rootpass1234',
        name: 'Root',
      } as any);
      // Raw service return still carries the internal UPPERCASE role; the
      // API-boundary lowercase happens in the TransformInterceptor.
      expect(first.user.role).toBe(Role.SUPER_ADMIN);

      await expect(
        auth.seedSuperAdmin({
          email: 'root2@example.test',
          password: 'rootpass1234',
          name: 'Root Two',
        } as any),
      ).rejects.toMatchObject({ status: 403 });
    });
  });

  describe('listUsers with filters', () => {
    it('filters by role + isActive, paginates, searches by name or email', async () => {
      const rootAdmin = await createUser(dataSource, { role: Role.SUPER_ADMIN });
      const tenants = await Promise.all([
        createUser(dataSource, { role: Role.TENANT, name: 'Alice A' }),
        createUser(dataSource, { role: Role.TENANT, name: 'Bob B' }),
        createUser(dataSource, {
          role: Role.TENANT,
          name: 'Charlie C',
          isActive: false,
        }),
      ]);
      await createUser(dataSource, { role: Role.MAINTAINER, name: 'Dave D' });

      const onlyTenants = await admin.listUsers({
        role: Role.TENANT,
        page: 1,
        limit: 10,
      } as any);
      expect(onlyTenants.total).toBe(3);

      const activeOnly = await admin.listUsers({
        role: Role.TENANT,
        isActive: true,
        page: 1,
        limit: 10,
      } as any);
      expect(activeOnly.total).toBe(2);

      const searchAlice = await admin.listUsers({
        search: 'alice',
        page: 1,
        limit: 10,
      } as any);
      expect(searchAlice.total).toBe(1);
      expect(searchAlice.data[0].name).toBe('Alice A');

      // Root admin + Dave + 3 tenants = 5 users total
      const everyone = await admin.listUsers({ page: 1, limit: 10 } as any);
      expect(everyone.total).toBe(5);
    });
  });

  describe('admin unit assignment', () => {
    it('addUnit + assignTenantToUnit + removeTenantFromUnit', async () => {
      const rootAdmin = await createUser(dataSource, { role: Role.SUPER_ADMIN });
      const landlord = await createUser(dataSource, { role: Role.LANDLORD });
      const maintainer = await createUser(dataSource, {
        role: Role.MAINTAINER,
      });
      const tenant = await createUser(dataSource, { role: Role.TENANT });

      const building = await createBuilding(dataSource, {
        ownerId: landlord.id,
        maintainerId: maintainer.id,
        createdById: rootAdmin.id,
      });

      const unit = await admin.addUnitForBuilding(building.id, rootAdmin, {
        unitNumber: '4A',
        floor: 4,
        monthlyRent: 1200,
      } as any);
      expect(unit.buildingId).toBe(building.id);

      await admin.assignTenantToUnit(unit.id, rootAdmin, tenant.id, true);
      const tenancies = await dataSource
        .getRepository(UnitTenant)
        .find({ where: { unitId: unit.id } });
      expect(tenancies).toHaveLength(1);
      expect(tenancies[0].tenantId).toBe(tenant.id);
      expect(tenancies[0].isPrimary).toBe(true);

      await admin.removeTenantFromUnit(unit.id, rootAdmin, tenant.id);
      const remaining = await dataSource
        .getRepository(UnitTenant)
        .count({ where: { unitId: unit.id } });
      expect(remaining).toBe(0);
    });

    it('returns 404 when unit does not exist', async () => {
      const rootAdmin = await createUser(dataSource, { role: Role.SUPER_ADMIN });
      await expect(
        admin.assignTenantToUnit(
          '00000000-0000-0000-0000-000000000000',
          rootAdmin,
          '00000000-0000-0000-0000-000000000001',
        ),
      ).rejects.toMatchObject({ status: 404 });
    });
  });

  describe('updateUser password hashing', () => {
    it('hashes the new password before saving', async () => {
      const u = await createUser(dataSource, { role: Role.TENANT });
      const updated = await admin.updateUser(u.id, {
        password: 'freshpassword123',
      } as any);
      expect('password' in updated).toBe(false);

      const fromDb = await dataSource
        .getRepository(User)
        .findOneOrFail({ where: { id: u.id } });
      expect(fromDb.password).not.toBe('freshpassword123');
      expect(fromDb.password.startsWith('$2')).toBe(true);
    });
  });
});
