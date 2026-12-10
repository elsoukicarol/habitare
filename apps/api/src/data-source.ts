import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { resolveDbConnection } from './config/db-connection';

config();

const dataSource = new DataSource({
  type: 'postgres',
  ...resolveDbConnection((key) => process.env[key], { direct: true }),
  entities: ['src/**/*.entity.ts'],
  migrations: ['src/migrations/*.ts'],
  synchronize: false,
});

export default dataSource;
