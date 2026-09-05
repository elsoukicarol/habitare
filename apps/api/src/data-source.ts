import 'reflect-metadata';
import { config } from 'dotenv';
import { DataSource } from 'typeorm';

config();

const env = (key: string, fallback?: string): string => {
  const value = process.env[key] ?? fallback;
  if (value === undefined) {
    throw new Error(`Environment variable ${key} is not set`);
  }
  return value;
};

const dataSource = new DataSource({
  type: 'postgres',
  host: env('DB_HOST', 'localhost'),
  port: Number(env('DB_PORT', '5432')),
  username: env('DB_USERNAME', 'postgres'),
  password: env('DB_PASSWORD', 'postgres'),
  database: env('DB_NAME', 'tenant_landlord_app'),
  entities: ['src/**/*.entity.ts'],
  migrations: ['src/migrations/*.ts'],
  synchronize: false,
});

export default dataSource;
