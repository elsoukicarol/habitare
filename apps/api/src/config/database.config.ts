import { extname, join } from 'path';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { resolveDbConnection } from './db-connection';

export const getDatabaseConfig = (
  configService: ConfigService,
): TypeOrmModuleOptions => ({
  type: 'postgres',
  ...resolveDbConnection((key) => configService.get<string>(key)),
  autoLoadEntities: true,
  synchronize: false,
  // Resolved from this file, not the working directory: the build nests output
  // under dist/src/ (scripts/ compiles alongside), and tests run the .ts source.
  migrations: [join(__dirname, '..', 'migrations', `*${extname(__filename)}`)],
  migrationsRun: configService.get<string>('DB_MIGRATIONS_RUN') === 'true',
});
