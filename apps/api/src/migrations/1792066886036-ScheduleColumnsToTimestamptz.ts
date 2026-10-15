import { MigrationInterface, QueryRunner } from 'typeorm';

const COLUMNS: [table: string, column: string][] = [
  ['announcements', 'scheduled_date'],
  ['maintenance_requests', 'scheduled_date'],
  ['schedule_proposals', 'proposed_date'],
];

// These columns drive scheduled jobs (announcement publishing, visit
// reminders), so they must name an instant, not a wall-clock time.
//
// As `timestamp` they hold the API process's local wall time: node-postgres
// serialises a Date in the process time zone and Postgres drops the offset. The
// conversion therefore reads them in this process's time zone. Run it from the
// same environment (same TZ) as the API that wrote the data.
export class ScheduleColumnsToTimestamptz1792066886036 implements MigrationInterface {
  private readonly tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column] of COLUMNS) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE TIMESTAMPTZ USING "${column}" AT TIME ZONE '${this.tz}'`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [table, column] of COLUMNS) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ALTER COLUMN "${column}" TYPE TIMESTAMP USING "${column}" AT TIME ZONE '${this.tz}'`,
      );
    }
  }
}
