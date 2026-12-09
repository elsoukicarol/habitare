import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAnnouncementRecipientNotifiedAt1792066886249 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "announcement_recipients" ADD "notified_at" TIMESTAMPTZ`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "announcement_recipients" DROP COLUMN "notified_at"`,
    );
  }
}
