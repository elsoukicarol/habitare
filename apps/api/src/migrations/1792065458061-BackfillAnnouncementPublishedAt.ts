import { MigrationInterface, QueryRunner } from 'typeorm';

// Before published_at existed every announcement was pushed to tenants the
// moment it was created, whatever its scheduled_date. Record that, so the
// scheduler does not resend them.
export class BackfillAnnouncementPublishedAt1792065458061 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "announcements" SET "published_at" = "created_at" WHERE "published_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE "announcements" SET "published_at" = NULL`);
  }
}
