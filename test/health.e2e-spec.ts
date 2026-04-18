import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { createDbTestApp } from './db-test-app';

describe('Health (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    ({ app } = await createDbTestApp());
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns { status: "ok" }', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect((res) => {
        expect(res.body.data).toEqual({ status: 'ok' });
      });
  });
});
