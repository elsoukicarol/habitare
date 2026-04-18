import { MigrationInterface, QueryRunner } from "typeorm";

export class AddInvitationRevokedAt1776515204146 implements MigrationInterface {
    name = 'AddInvitationRevokedAt1776515204146'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "schedule_proposals" ADD "decline_reason" text`);
        await queryRunner.query(`ALTER TABLE "schedule_proposals" ADD "responded_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "schedule_proposals" ADD "superseded_by_proposal_id" uuid`);
        await queryRunner.query(`ALTER TABLE "invitations" ADD "revoked_at" TIMESTAMP WITH TIME ZONE`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "notification_prefs" SET DEFAULT '{"pushEnabled":true,"urgentOnly":false,"emailEnabled":true}'::jsonb`);
        // The partial-unique index references status = 'PENDING' which is
        // incompatible with the enum-swap-through-text cast below. Drop and
        // recreate it around the enum alteration.
        await queryRunner.query(`DROP INDEX IF EXISTS "schedule_proposals_one_pending_per_request"`);
        await queryRunner.query(`ALTER TYPE "public"."schedule_proposals_status_enum" RENAME TO "schedule_proposals_status_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."schedule_proposals_status_enum" AS ENUM('PENDING', 'ACCEPTED', 'COUNTER_PROPOSED', 'DECLINED')`);
        await queryRunner.query(`ALTER TABLE "schedule_proposals" ALTER COLUMN "status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "schedule_proposals" ALTER COLUMN "status" TYPE "public"."schedule_proposals_status_enum" USING "status"::"text"::"public"."schedule_proposals_status_enum"`);
        await queryRunner.query(`ALTER TABLE "schedule_proposals" ALTER COLUMN "status" SET DEFAULT 'PENDING'`);
        await queryRunner.query(`DROP TYPE "public"."schedule_proposals_status_enum_old"`);
        await queryRunner.query(`CREATE UNIQUE INDEX "schedule_proposals_one_pending_per_request" ON "schedule_proposals" ("request_id") WHERE status = 'PENDING'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TYPE "public"."schedule_proposals_status_enum_old" AS ENUM('PENDING', 'ACCEPTED', 'COUNTER_PROPOSED')`);
        await queryRunner.query(`ALTER TABLE "schedule_proposals" ALTER COLUMN "status" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "schedule_proposals" ALTER COLUMN "status" TYPE "public"."schedule_proposals_status_enum_old" USING "status"::"text"::"public"."schedule_proposals_status_enum_old"`);
        await queryRunner.query(`ALTER TABLE "schedule_proposals" ALTER COLUMN "status" SET DEFAULT 'PENDING'`);
        await queryRunner.query(`DROP TYPE "public"."schedule_proposals_status_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."schedule_proposals_status_enum_old" RENAME TO "schedule_proposals_status_enum"`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "notification_prefs" SET DEFAULT '{"urgentOnly": false, "pushEnabled": true, "emailEnabled": true}'`);
        await queryRunner.query(`ALTER TABLE "invitations" DROP COLUMN "revoked_at"`);
        await queryRunner.query(`ALTER TABLE "schedule_proposals" DROP COLUMN "superseded_by_proposal_id"`);
        await queryRunner.query(`ALTER TABLE "schedule_proposals" DROP COLUMN "responded_at"`);
        await queryRunner.query(`ALTER TABLE "schedule_proposals" DROP COLUMN "decline_reason"`);
    }

}
