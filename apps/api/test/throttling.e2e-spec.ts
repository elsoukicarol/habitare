import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { createDbTestApp, resetDatabase } from './db-test-app';
import { buildScenario, TEST_USER_PASSWORD } from './fixtures';

// KAN-91: the 10/min 'auth' throttler used to apply to every route, so normal
// use hit 429 within a minute. It must apply only to routes that opt in with
// @AuthThrottle(), and still apply there.
describe('Rate limiting (e2e)', () => {
  let app: INestApplication;
  let dataSource: DataSource;

  beforeAll(async () => {
    ({ app, dataSource } = await createDbTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await resetDatabase(dataSource);
  });

  it('lets an authenticated user make more than 10 requests a minute', async () => {
    const { tenant } = await buildScenario(dataSource);
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: tenant.email, password: TEST_USER_PASSWORD })
      .expect(201);
    const token = (login.body as { data: { token: string } }).data.token;

    const statuses: number[] = [];
    for (let i = 0; i < 15; i++) {
      const res = await request(app.getHttpServer())
        .get('/api/v1/maintenance-requests')
        .set('Authorization', `Bearer ${token}`);
      statuses.push(res.status);
    }

    expect(statuses).not.toContain(429);
  });

  it('still limits sign-in attempts to 10 a minute', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'nobody@example.com', password: 'wrong-password' });
      statuses.push(res.status);
    }

    expect(statuses[statuses.length - 1]).toBe(429);
  });

  it('still limits public invitation-token lookups to 10 a minute', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const res = await request(app.getHttpServer()).get(
        '/api/v1/invitations/by-token/not-a-real-token',
      );
      statuses.push(res.status);
    }

    expect(statuses[statuses.length - 1]).toBe(429);
  });
});
