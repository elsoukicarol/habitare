import { MigrationInterface, QueryRunner } from 'typeorm';

// Every recipient of an already-published announcement was notified when it
// was published. Without this a retried publish job would notify them again.
export class BackfillAnnouncementRecipientNotifiedAt1792066886467 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "announcement_recipients" r SET "notified_at" = a."published_at"
       FROM "announcements" a
       WHERE a."id" = r."announcement_id" AND a."published_at" IS NOT NULL AND r."notified_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "announcement_recipients" SET "notified_at" = NULL`,
    );
  }
}
