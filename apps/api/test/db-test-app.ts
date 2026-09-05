import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { LoggingInterceptor } from '../src/common/interceptors/logging.interceptor';
import { TransformInterceptor } from '../src/common/interceptors/transform.interceptor';
import { HttpExceptionFilter } from '../src/common/filters/http-exception.filter';

/**
 * Boot a full NestJS app wired to the test Postgres. `synchronize(true)` is
 * called after boot so the schema matches current entities. Production still
 * runs via migrations — this shortcut is test-only. Caller cleans rows
 * between tests via `resetDatabase`.
 */
export async function createDbTestApp(): Promise<{
  app: INestApplication;
  moduleRef: TestingModule;
  dataSource: DataSource;
}> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalInterceptors(new LoggingInterceptor(), new TransformInterceptor());
  app.useGlobalFilters(new HttpExceptionFilter());
  await app.init();

  const dataSource = moduleRef.get(DataSource);
  await dataSource.synchronize(true);
  // Sequences aren't managed by synchronize — create the reference-id sequence
  // here so MaintenanceRequest inserts can allocate REQ-### values.
  await dataSource.query(
    'CREATE SEQUENCE IF NOT EXISTS maintenance_request_ref_seq START 1',
  );

  return { app, moduleRef, dataSource };
}

export async function resetDatabase(dataSource: DataSource): Promise<void> {
  const tables = dataSource.entityMetadatas
    .map((m) => `"${m.tableName}"`)
    .join(', ');
  if (!tables) return;
  await dataSource.query(`TRUNCATE TABLE ${tables} RESTART IDENTITY CASCADE`);
}
