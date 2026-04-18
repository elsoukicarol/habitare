import {
  ExecutionContext,
  INestApplication,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { BuildingsController } from '../src/modules/buildings/buildings.controller';
import { BuildingsService } from '../src/modules/buildings/buildings.service';
import { Building } from '../src/modules/buildings/entities/building.entity';
import { Unit } from '../src/modules/buildings/entities/unit.entity';
import { UnitTenant } from '../src/modules/buildings/entities/unit-tenant.entity';
import { UsersService } from '../src/modules/users/users.service';
import { JwtAuthGuard } from '../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { Role } from '../src/common/enums';

// A Building owned by "owner-A" and maintained by "maint-A".
// Users "owner-B" and "maint-B" must see it as if it doesn't exist.
const building = {
  id: '11111111-1111-1111-1111-111111111111',
  name: 'Casa del Mar',
  ownerId: 'owner-A',
  maintainerId: 'maint-A',
  units: [],
};

const callerRef: { user: { id: string; role: Role } | null } = { user: null };

describe('Buildings tenancy isolation (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [BuildingsController],
      providers: [
        BuildingsService,
        { provide: getRepositoryToken(Building), useValue: { findOne: jest.fn().mockResolvedValue(building) } },
        { provide: getRepositoryToken(Unit), useValue: {} },
        { provide: getRepositoryToken(UnitTenant), useValue: {} },
        { provide: UsersService, useValue: {} },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (ctx: ExecutionContext) => {
          const req = ctx.switchToHttp().getRequest();
          if (!callerRef.user) return false;
          req.user = callerRef.user;
          return true;
        },
      })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('owner-A reads their own building → 200', async () => {
    callerRef.user = { id: 'owner-A', role: Role.LANDLORD };
    await request(app.getHttpServer())
      .get('/buildings/11111111-1111-1111-1111-111111111111')
      .expect(200);
  });

  it('owner-B reads owner-A\'s building → 404', async () => {
    callerRef.user = { id: 'owner-B', role: Role.LANDLORD };
    await request(app.getHttpServer())
      .get('/buildings/11111111-1111-1111-1111-111111111111')
      .expect(404);
  });

  it('unassigned maintainer reads a different building → 404', async () => {
    callerRef.user = { id: 'maint-B', role: Role.MAINTAINER };
    await request(app.getHttpServer())
      .get('/buildings/11111111-1111-1111-1111-111111111111')
      .expect(404);
  });

  it('tenant reads any building → 404 (helper rejects the role)', async () => {
    callerRef.user = { id: 'tenant-X', role: Role.TENANT };
    await request(app.getHttpServer())
      .get('/buildings/11111111-1111-1111-1111-111111111111')
      .expect(404);
  });

  it('SUPER_ADMIN reads any building → 200', async () => {
    callerRef.user = { id: 'root', role: Role.SUPER_ADMIN };
    await request(app.getHttpServer())
      .get('/buildings/11111111-1111-1111-1111-111111111111')
      .expect(200);
  });
});
