import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  ALTER TABLE "users" ADD COLUMN "sso_subject" varchar;
  CREATE UNIQUE INDEX "users_sso_subject_idx" ON "users" USING btree ("sso_subject");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
  DROP INDEX "users_sso_subject_idx";
  ALTER TABLE "users" DROP COLUMN "sso_subject";`)
}
