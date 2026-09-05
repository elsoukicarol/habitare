import { MigrationInterface, QueryRunner } from "typeorm";

export class RemoveLandlordRole1782940436027 implements MigrationInterface {
    name = 'RemoveLandlordRole1782940436027'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Expense flagging was a landlord-only feature — drop it entirely.
        await queryRunner.query(`ALTER TABLE "expense_flags" DROP CONSTRAINT "FK_bd8ef74f91585472408bcffc631"`);
        await queryRunner.query(`ALTER TABLE "expense_flags" DROP CONSTRAINT "FK_b9fb683c2b7f0d0f4d34d90c81a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b9fb683c2b7f0d0f4d34d90c81"`);
        await queryRunner.query(`DROP TABLE "expense_flags"`);

        // Buildings no longer have a landlord owner — admin (created_by_id) manages them.
        await queryRunner.query(`ALTER TABLE "buildings" DROP CONSTRAINT "FK_14012ebb379ba95d0975a7ba361"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_14012ebb379ba95d0975a7ba36"`);
        await queryRunner.query(`ALTER TABLE "buildings" DROP COLUMN "owner_id"`);

        // Drop LANDLORD from the users role enum.
        await queryRunner.query(`ALTER TYPE "public"."users_role_enum" RENAME TO "users_role_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('SUPER_ADMIN', 'MAINTAINER', 'TENANT')`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "role" TYPE "public"."users_role_enum" USING "role"::"text"::"public"."users_role_enum"`);
        await queryRunner.query(`DROP TYPE "public"."users_role_enum_old"`);

        // Drop LANDLORD from the invitations role enum.
        await queryRunner.query(`ALTER TYPE "public"."invitations_role_enum" RENAME TO "invitations_role_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."invitations_role_enum" AS ENUM('SUPER_ADMIN', 'MAINTAINER', 'TENANT')`);
        await queryRunner.query(`ALTER TABLE "invitations" ALTER COLUMN "role" TYPE "public"."invitations_role_enum" USING "role"::"text"::"public"."invitations_role_enum"`);
        await queryRunner.query(`DROP TYPE "public"."invitations_role_enum_old"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        // Restore LANDLORD in the invitations role enum.
        await queryRunner.query(`ALTER TYPE "public"."invitations_role_enum" RENAME TO "invitations_role_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."invitations_role_enum" AS ENUM('SUPER_ADMIN', 'LANDLORD', 'MAINTAINER', 'TENANT')`);
        await queryRunner.query(`ALTER TABLE "invitations" ALTER COLUMN "role" TYPE "public"."invitations_role_enum" USING "role"::"text"::"public"."invitations_role_enum"`);
        await queryRunner.query(`DROP TYPE "public"."invitations_role_enum_old"`);

        // Restore LANDLORD in the users role enum.
        await queryRunner.query(`ALTER TYPE "public"."users_role_enum" RENAME TO "users_role_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."users_role_enum" AS ENUM('SUPER_ADMIN', 'LANDLORD', 'MAINTAINER', 'TENANT')`);
        await queryRunner.query(`ALTER TABLE "users" ALTER COLUMN "role" TYPE "public"."users_role_enum" USING "role"::"text"::"public"."users_role_enum"`);
        await queryRunner.query(`DROP TYPE "public"."users_role_enum_old"`);

        // Restore the buildings owner column, index, and FK.
        await queryRunner.query(`ALTER TABLE "buildings" ADD "owner_id" uuid NOT NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_14012ebb379ba95d0975a7ba36" ON "buildings" ("owner_id") `);
        await queryRunner.query(`ALTER TABLE "buildings" ADD CONSTRAINT "FK_14012ebb379ba95d0975a7ba361" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);

        // Restore the expense_flags table, index, and FKs.
        await queryRunner.query(`CREATE TABLE "expense_flags" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "expense_id" uuid NOT NULL, "flagged_by_id" uuid NOT NULL, "reason" text NOT NULL, "notes" text, "created_at" TIMESTAMP NOT NULL DEFAULT now(), "resolved_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_476c7552b033819b64796a36392" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_b9fb683c2b7f0d0f4d34d90c81" ON "expense_flags" ("expense_id") `);
        await queryRunner.query(`ALTER TABLE "expense_flags" ADD CONSTRAINT "FK_b9fb683c2b7f0d0f4d34d90c81a" FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "expense_flags" ADD CONSTRAINT "FK_bd8ef74f91585472408bcffc631" FOREIGN KEY ("flagged_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
    }

}
