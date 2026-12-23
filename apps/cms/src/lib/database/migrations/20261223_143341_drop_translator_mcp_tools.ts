import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_translator_translate_document";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_translator_translate_in_bulk";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_translator_translate_and_publish";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_translator_get_document_status";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_translator_get_collection_status";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_translator_get_staleness";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_translator_dismiss_staleness";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_translator_run_job";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_translator_cancel_jobs";
  ALTER TABLE "payload_mcp_api_keys" DROP COLUMN "payload_mcp_tool_translator_cancel_collection_jobs";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_translator_translate_document" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_translator_translate_in_bulk" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_translator_translate_and_publish" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_translator_get_document_status" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_translator_get_collection_status" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_translator_get_staleness" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_translator_dismiss_staleness" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_translator_run_job" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_translator_cancel_jobs" boolean DEFAULT true;
  ALTER TABLE "payload_mcp_api_keys" ADD COLUMN "payload_mcp_tool_translator_cancel_collection_jobs" boolean DEFAULT true;`)
}
