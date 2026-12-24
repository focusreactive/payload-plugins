import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "translator_runs" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"handle" varchar NOT NULL,
  	"collection_slug" varchar NOT NULL,
  	"collection_id" varchar NOT NULL,
  	"source_lng" varchar NOT NULL,
  	"target_lng" varchar NOT NULL,
  	"filters" varchar,
  	"publish_on_translation" boolean DEFAULT false NOT NULL,
  	"requester_id" varchar,
  	"requester_collection" varchar,
  	"queued_at" timestamp(3) with time zone NOT NULL,
  	"started_at" timestamp(3) with time zone,
  	"settled_at" timestamp(3) with time zone,
  	"outcome" varchar,
  	"error" varchar,
  	"attempts" numeric,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "translator_runs_id" integer;
  CREATE INDEX "translator_runs_handle_idx" ON "translator_runs" USING btree ("handle");
  CREATE INDEX "translator_runs_settled_at_idx" ON "translator_runs" USING btree ("settled_at");
  CREATE INDEX "translator_runs_updated_at_idx" ON "translator_runs" USING btree ("updated_at");
  CREATE INDEX "translator_runs_created_at_idx" ON "translator_runs" USING btree ("created_at");
  CREATE UNIQUE INDEX "handle_targetLng_idx" ON "translator_runs" USING btree ("handle","target_lng");
  CREATE INDEX "collectionSlug_collectionId_idx" ON "translator_runs" USING btree ("collection_slug","collection_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_translator_runs_fk" FOREIGN KEY ("translator_runs_id") REFERENCES "public"."translator_runs"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_translator_runs_id_idx" ON "payload_locked_documents_rels" USING btree ("translator_runs_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_translator_runs_fk";
  
  DROP INDEX "payload_locked_documents_rels_translator_runs_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "translator_runs_id";
  ALTER TABLE "translator_runs" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "translator_runs" CASCADE;`)
}
