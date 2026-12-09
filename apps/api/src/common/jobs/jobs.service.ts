import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { PgBoss, type Db } from 'pg-boss';
import { EntityManager } from 'typeorm';

export const QUEUES = {
  ANNOUNCEMENT_PUBLISH: 'announcement-publish',
  VISIT_REMINDER: 'visit-reminder',
} as const;

export type QueueName = (typeof QUEUES)[keyof typeof QUEUES];

export interface EnqueueOptions {
  /** Run no earlier than this. Omitted means as soon as a worker is free. */
  startAfter?: Date;
  /**
   * Enqueueing again with the same key is a no-op while the first job is still
   * retained. pg-boss's `singletonKey` would not do this on a standard queue,
   * so the key becomes the job's id instead, and pg-boss ignores the duplicate.
   */
  dedupeKey?: string;
}

/**
 * Durable delayed jobs, stored by pg-boss in the `pgboss` schema of the app's
 * own Postgres. Callers enqueue inside their TypeORM transaction, so a job
 * exists if and only if the change that caused it committed.
 *
 * This is the only file that talks to pg-boss; swap the backend here.
 */
@Injectable()
export class JobsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(JobsService.name);
  private readonly boss: PgBoss;

  constructor(configService: ConfigService) {
    this.boss = new PgBoss({
      host: configService.get<string>('DB_HOST', 'localhost'),
      port: Number(configService.get<number>('DB_PORT', 5432)),
      user: configService.get<string>('DB_USERNAME', 'postgres'),
      password: configService.get<string>('DB_PASSWORD', 'postgres'),
      database: configService.get<string>('DB_NAME', 'tenant_landlord_app'),
      schema: 'pgboss',
    });
    this.boss.on('error', (err) =>
      this.logger.error(
        'pg-boss error',
        err instanceof Error ? err.stack : err,
      ),
    );
  }

  async onModuleInit(): Promise<void> {
    await this.boss.start();
    for (const name of Object.values(QUEUES)) {
      if (await this.boss.getQueue(name)) continue;
      await this.boss.createQueue(name, {
        retryLimit: 5,
        retryDelay: 30,
        retryBackoff: true,
      });
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.boss.stop({ graceful: true });
  }

  /** Enqueue as part of `manager`'s transaction. */
  async enqueue<T extends object>(
    manager: EntityManager,
    queue: QueueName,
    data: T,
    options: EnqueueOptions = {},
  ): Promise<void> {
    await this.boss.send(queue, data, {
      startAfter: options.startAfter,
      id: options.dedupeKey
        ? deterministicId(`${queue}:${options.dedupeKey}`)
        : undefined,
      db: transactionDb(manager),
    });
  }

  /**
   * Run `handler` for every job on `queue`. A throw fails the job and pg-boss
   * retries it with backoff, so handlers must be safe to run more than once.
   */
  async work<T extends object>(
    queue: QueueName,
    handler: (data: T) => Promise<void>,
  ): Promise<void> {
    await this.boss.work<T>(queue, async (jobs) => {
      for (const job of jobs) await handler(job.data);
    });
  }
}

// A UUID derived from `name` (version-5 layout over SHA-1), as pg-boss job ids
// must be UUIDs.
function deterministicId(name: string): string {
  const hash = createHash('sha1').update(name).digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// pg-boss's `db` option: anything that can run SQL, here the transaction.
function transactionDb(manager: EntityManager): Db {
  const runner = manager.queryRunner;
  if (!runner?.isTransactionActive) {
    throw new Error('JobsService.enqueue must be called inside a transaction');
  }
  return {
    executeSql: async (text, values) => {
      const result = await runner.query(text, values, true);
      return { rows: result.records };
    },
  };
}
