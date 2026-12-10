// Demo mode is read from the environment, so it must be set before the app
// module graph is built.
process.env.DEMO_MODE = 'true';
process.env.DEMO_RESET_TOKEN = 'demo-reset-test-token';

import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { createDbTestApp } from './db-test-app';
import { S3Service } from '../src/common/services/s3.service';
import { EmailService } from '../src/common/services/email.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { DemoSeedService } from '../src/modules/demo/demo-seed.service';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../src/common/demo/demo';
import { MaintenanceRequest } from '../src/modules/requests/entities/maintenance-request.entity';
import { User } from '../src/modules/users/entities/user.entity';
import { RequestStatus } from '../src/common/enums';

describe('Public demo (integration, real DB)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;
  let seed: DemoSeedService;
  let auth: AuthService;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
    // The seed resolves requests, which renders and uploads a PDF.
    jest.spyOn(app.get(S3Service), 'upload').mockResolvedValue('stub-key');
    seed = app.get(DemoSeedService);
    auth = app.get(AuthService);
  });

  afterAll(async () => {
    delete process.env.DEMO_MODE;
    delete process.env.DEMO_RESET_TOKEN;
    await app.close();
  });

  describe('seed', () => {
    beforeAll(async () => {
      await seed.reset();
    });

    it('lets both published accounts log in with the published password', async () => {
      for (const email of Object.values(DEMO_ACCOUNTS)) {
        const res = await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({ email, password: DEMO_PASSWORD });
        expect(res.status).toBe(201);
      }
    });

    it('does not give the super admin the published password', async () => {
      await expect(
        auth.login({
          email: 'admin@habitare.example',
          password: DEMO_PASSWORD,
        }),
      ).rejects.toMatchObject({ status: 401 });
    });

    it('covers every request stage a visitor should see', async () => {
      const statuses = new Set(
        (await dataSource.getRepository(MaintenanceRequest).find()).map(
          (r) => r.status,
        ),
      );
      for (const s of [
        RequestStatus.OPEN,
        RequestStatus.ACKNOWLEDGED,
        RequestStatus.RESOLVED,
      ]) {
        expect(statuses).toContain(s);
      }
    });

    it('is repeatable: a second reset yields the same data, not duplicates', async () => {
      const first = await dataSource.getRepository(User).count();
      const summary = await seed.reset();
      expect(await dataSource.getRepository(User).count()).toBe(first);
      expect(summary.users).toBe(first);
      expect(await dataSource.getRepository(MaintenanceRequest).count()).toBe(
        summary.requests,
      );
    });
  });

  describe('lockout', () => {
    beforeEach(async () => {
      await seed.reset();
    });

    it('never locks a published demo account', async () => {
      for (let i = 0; i < 7; i++) {
        await expect(
          auth.login({ email: DEMO_ACCOUNTS.tenant, password: 'wrong' }),
        ).rejects.toMatchObject({ status: 401 });
      }
      await expect(
        auth.login({ email: DEMO_ACCOUNTS.tenant, password: DEMO_PASSWORD }),
      ).resolves.toBeDefined();
    });

    it('still locks every other account', async () => {
      const email = 'admin@habitare.example';
      const statuses: number[] = [];
      for (let i = 0; i < 6; i++) {
        statuses.push(
          await auth
            .login({ email, password: 'wrong' })
            .then(() => 200)
            .catch((e: { status: number }) => e.status),
        );
      }
      expect(statuses).toContain(423);
    });
  });

  it('logs instead of sending email', async () => {
    const email = app.get(EmailService);
    const send = jest.spyOn(
      (email as unknown as { ses: { send: () => Promise<unknown> } }).ses,
      'send',
    );
    await email.sendInviteEmail('x@habitare.example', 'tok', 'TENANT', 'Marta');
    await email.sendPasswordResetEmail('x@habitare.example', 'tok');
    expect(send).not.toHaveBeenCalled();
  });

  describe('POST /demo/reset', () => {
    it('rejects a missing or wrong token', async () => {
      await request(app.getHttpServer()).post('/api/v1/demo/reset').expect(401);
      await request(app.getHttpServer())
        .post('/api/v1/demo/reset')
        .set('x-demo-reset-token', 'nope')
        .expect(401);
    });

    it('reseeds with the right token', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/demo/reset')
        .set('x-demo-reset-token', 'demo-reset-test-token')
        .expect(200);
      expect((res.body as { data: unknown }).data).toMatchObject({
        buildings: 3,
        requests: 10,
      });
    });
  });
});
