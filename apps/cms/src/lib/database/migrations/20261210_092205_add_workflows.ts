import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_workflow_instances_status" AS ENUM('active', 'completed', 'aborted');
  ALTER TYPE "public"."enum_payload_jobs_log_task_slug" ADD VALUE 'workflowsPluginEffect' BEFORE 'schedulePublish';
  ALTER TYPE "public"."enum_payload_jobs_log_task_slug" ADD VALUE 'workflowsPluginTick' BEFORE 'schedulePublish';
  ALTER TYPE "public"."enum_payload_jobs_task_slug" ADD VALUE 'workflowsPluginEffect' BEFORE 'schedulePublish';
  ALTER TYPE "public"."enum_payload_jobs_task_slug" ADD VALUE 'workflowsPluginTick' BEFORE 'schedulePublish';
  CREATE TABLE "workflow_instances" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"workflow" varchar NOT NULL,
  	"subject_collection" varchar NOT NULL,
  	"subject_id" varchar NOT NULL,
  	"stage" varchar NOT NULL,
  	"status" "enum_workflow_instances_status" NOT NULL,
  	"fields" jsonb,
  	"activities" jsonb,
  	"fired" jsonb,
  	"visit" numeric DEFAULT 0 NOT NULL,
  	"visited" jsonb,
  	"next_seq" numeric DEFAULT 1 NOT NULL,
  	"started_by" jsonb,
  	"schema_version" numeric NOT NULL,
  	"definition_version" varchar,
  	"assignees" varchar,
  	"revision" numeric DEFAULT 1 NOT NULL,
  	"active_key" varchar NOT NULL,
  	"completed_at" timestamp(3) with time zone,
  	"published_at" timestamp(3) with time zone,
  	"approved" jsonb,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "workflow_events" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"run_id" integer NOT NULL,
  	"seq" numeric NOT NULL,
  	"type" varchar NOT NULL,
  	"at" timestamp(3) with time zone NOT NULL,
  	"workflow" varchar NOT NULL,
  	"subject_collection" varchar NOT NULL,
  	"subject_id" varchar NOT NULL,
  	"stage" varchar,
  	"actor_id" varchar,
  	"via" varchar,
  	"cause" varchar,
  	"activity" varchar,
  	"action" varchar,
  	"transition" varchar,
  	"to_stage" varchar,
  	"effect" varchar,
  	"status" varchar,
  	"detail" jsonb
  );
  
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_workflows_list_definitions" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_workflows_list_instances" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_workflows_get_state" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_workflows_start" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_workflows_fire_action" boolean DEFAULT true;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "workflow_instances_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "workflow_events_id" integer;
  ALTER TABLE "workflow_events" ADD CONSTRAINT "workflow_events_run_id_workflow_instances_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."workflow_instances"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "workflow_instances_workflow_idx" ON "workflow_instances" USING btree ("workflow");
  CREATE INDEX "workflow_instances_subject_collection_idx" ON "workflow_instances" USING btree ("subject_collection");
  CREATE INDEX "workflow_instances_subject_id_idx" ON "workflow_instances" USING btree ("subject_id");
  CREATE INDEX "workflow_instances_stage_idx" ON "workflow_instances" USING btree ("stage");
  CREATE INDEX "workflow_instances_status_idx" ON "workflow_instances" USING btree ("status");
  CREATE INDEX "workflow_instances_assignees_idx" ON "workflow_instances" USING btree ("assignees");
  CREATE UNIQUE INDEX "workflow_instances_active_key_idx" ON "workflow_instances" USING btree ("active_key");
  CREATE INDEX "workflow_instances_updated_at_idx" ON "workflow_instances" USING btree ("updated_at");
  CREATE INDEX "workflow_instances_created_at_idx" ON "workflow_instances" USING btree ("created_at");
  CREATE INDEX "subjectCollection_subjectId_status_idx" ON "workflow_instances" USING btree ("subject_collection","subject_id","status");
  CREATE INDEX "workflow_events_run_idx" ON "workflow_events" USING btree ("run_id");
  CREATE INDEX "workflow_events_type_idx" ON "workflow_events" USING btree ("type");
  CREATE INDEX "workflow_events_at_idx" ON "workflow_events" USING btree ("at");
  CREATE INDEX "workflow_events_actor_id_idx" ON "workflow_events" USING btree ("actor_id");
  CREATE UNIQUE INDEX "run_seq_idx" ON "workflow_events" USING btree ("run_id","seq");
  CREATE INDEX "subjectCollection_subjectId_idx" ON "workflow_events" USING btree ("subject_collection","subject_id");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_workflow_instances_fk" FOREIGN KEY ("workflow_instances_id") REFERENCES "public"."workflow_instances"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_workflow_events_fk" FOREIGN KEY ("workflow_events_id") REFERENCES "public"."workflow_events"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_workflow_instances_id_idx" ON "payload_locked_documents_rels" USING btree ("workflow_instances_id");
  CREATE INDEX "payload_locked_documents_rels_workflow_events_id_idx" ON "payload_locked_documents_rels" USING btree ("workflow_events_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "workflow_instances" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "workflow_events" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "workflow_instances" CASCADE;
  DROP TABLE "workflow_events" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_workflow_instances_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_workflow_events_fk";
  
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_log_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_log_task_slug" AS ENUM('inline', 'schedulePublish');
  ALTER TABLE "payload_jobs_log" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_log_task_slug" USING "task_slug"::"public"."enum_payload_jobs_log_task_slug";
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE text;
  DROP TYPE "public"."enum_payload_jobs_task_slug";
  CREATE TYPE "public"."enum_payload_jobs_task_slug" AS ENUM('inline', 'schedulePublish');
  ALTER TABLE "payload_jobs" ALTER COLUMN "task_slug" SET DATA TYPE "public"."enum_payload_jobs_task_slug" USING "task_slug"::"public"."enum_payload_jobs_task_slug";
  DROP INDEX "payload_locked_documents_rels_workflow_instances_id_idx";
  DROP INDEX "payload_locked_documents_rels_workflow_events_id_idx";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_workflows_list_definitions";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_workflows_list_instances";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_workflows_get_state";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_workflows_start";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_workflows_fire_action";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "workflow_instances_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "workflow_events_id";
  DROP TYPE "public"."enum_workflow_instances_status";`)
}
