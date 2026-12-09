import {
  ExecutionContext,
  INestApplication,
  NotFoundException,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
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
import { Role } from '../src/common/enums';

// A Building maintained by "maint-A".
// Users "maint-B" and tenants must see it as if it doesn't exist.
const building = {
  id: '11111111-1111-1111-1111-111111111111',
  name: 'Casa del Mar',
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
        // Production registers its guards globally (APP_GUARD in AppModule), so
        // overrideGuard() on a bare controller module overrides nothing and no
        // guard runs. Stand in for JwtAuthGuard the same way. RolesGuard is left
        // out so the service-level tenancy check is what gets exercised.
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (ctx: ExecutionContext) => {
              const req = ctx.switchToHttp().getRequest();
              if (!callerRef.user) return false;
              req.user = callerRef.user;
              return true;
            },
          },
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('assigned maintainer reads their own building → 200', async () => {
    callerRef.user = { id: 'maint-A', role: Role.MAINTAINER };
    await request(app.getHttpServer())
      .get('/buildings/11111111-1111-1111-1111-111111111111')
      .expect(200);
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
