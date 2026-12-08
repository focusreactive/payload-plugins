import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "site_clients" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"enable_a_p_i_key" boolean,
  	"api_key" varchar,
  	"api_key_index" varchar
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "site_clients_id" integer;
  ALTER TABLE "payload_preferences_rels" ADD COLUMN "site_clients_id" integer;
  CREATE UNIQUE INDEX "site_clients_name_idx" ON "site_clients" USING btree ("name");
  CREATE INDEX "site_clients_updated_at_idx" ON "site_clients" USING btree ("updated_at");
  CREATE INDEX "site_clients_created_at_idx" ON "site_clients" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_site_clients_fk" FOREIGN KEY ("site_clients_id") REFERENCES "public"."site_clients"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_preferences_rels" ADD CONSTRAINT "payload_preferences_rels_site_clients_fk" FOREIGN KEY ("site_clients_id") REFERENCES "public"."site_clients"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_site_clients_id_idx" ON "payload_locked_documents_rels" USING btree ("site_clients_id");
  CREATE INDEX "payload_preferences_rels_site_clients_id_idx" ON "payload_preferences_rels" USING btree ("site_clients_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "site_clients" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "site_clients" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_site_clients_fk";
  
  ALTER TABLE "payload_preferences_rels" DROP CONSTRAINT "payload_preferences_rels_site_clients_fk";
  
  DROP INDEX "payload_locked_documents_rels_site_clients_id_idx";
  DROP INDEX "payload_preferences_rels_site_clients_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "site_clients_id";
  ALTER TABLE "payload_preferences_rels" DROP COLUMN "site_clients_id";`)
}
