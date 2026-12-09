import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAnnouncementPublishedAt1792065408913 implements MigrationInterface {
  name = 'AddAnnouncementPublishedAt1792065408913';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "announcements" ADD "published_at" TIMESTAMPTZ`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "announcements" DROP COLUMN "published_at"`,
    );
  }
}
