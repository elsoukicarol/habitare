import { ExecutionContext, INestApplication, UnauthorizedException } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AuthController } from '../src/modules/auth/auth.controller';
import { AuthService } from '../src/modules/auth/auth.service';

describe('Auth logout (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        {
          provide: AuthService,
          useValue: {
            logout: jest.fn().mockResolvedValue(undefined),
            login: jest.fn(),
            seedSuperAdmin: jest.fn(),
            refreshToken: jest.fn(),
            validateInvite: jest.fn(),
            register: jest.fn(),
          },
        },
        // Production registers JwtAuthGuard globally (APP_GUARD in AppModule),
        // so overrideGuard() on a bare controller module overrides nothing.
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (ctx: ExecutionContext) => {
              const req = ctx.switchToHttp().getRequest();
              if (!req.headers.authorization) {
                throw new UnauthorizedException();
              }
              req.user = { id: 'test-user-id' };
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

  it('POST /auth/logout → 204 with valid bearer token', () => {
    return request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', 'Bearer valid-token')
      .expect(204);
  });

  it('POST /auth/logout → 401 without bearer token', () => {
    return request(app.getHttpServer())
      .post('/auth/logout')
      .expect(401);
  });
});
