import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_page_blocks_cards_grid_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_page_blocks_cards_grid_items_icon" ADD VALUE 'pen-line';
  ALTER TYPE "public"."enum_page_blocks_cards_grid_items_icon" ADD VALUE 'signpost';
  ALTER TYPE "public"."enum_page_blocks_cards_grid_items_icon" ADD VALUE 'chart-line';
  ALTER TYPE "public"."enum_page_blocks_cards_grid_items_icon" ADD VALUE 'phone';
  ALTER TYPE "public"."enum_page_blocks_cards_grid_items_icon" ADD VALUE 'mail';
  ALTER TYPE "public"."enum_page_blocks_cards_grid_items_icon" ADD VALUE 'funnel';
  ALTER TYPE "public"."enum_page_blocks_cards_grid_items_icon" ADD VALUE 'trending-up';
  ALTER TYPE "public"."enum__page_v_blocks_cards_grid_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum__page_v_blocks_cards_grid_items_icon" ADD VALUE 'pen-line';
  ALTER TYPE "public"."enum__page_v_blocks_cards_grid_items_icon" ADD VALUE 'signpost';
  ALTER TYPE "public"."enum__page_v_blocks_cards_grid_items_icon" ADD VALUE 'chart-line';
  ALTER TYPE "public"."enum__page_v_blocks_cards_grid_items_icon" ADD VALUE 'phone';
  ALTER TYPE "public"."enum__page_v_blocks_cards_grid_items_icon" ADD VALUE 'mail';
  ALTER TYPE "public"."enum__page_v_blocks_cards_grid_items_icon" ADD VALUE 'funnel';
  ALTER TYPE "public"."enum__page_v_blocks_cards_grid_items_icon" ADD VALUE 'trending-up';
  ALTER TYPE "public"."enum_posts_blocks_cards_grid_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_posts_blocks_cards_grid_items_icon" ADD VALUE 'pen-line';
  ALTER TYPE "public"."enum_posts_blocks_cards_grid_items_icon" ADD VALUE 'signpost';
  ALTER TYPE "public"."enum_posts_blocks_cards_grid_items_icon" ADD VALUE 'chart-line';
  ALTER TYPE "public"."enum_posts_blocks_cards_grid_items_icon" ADD VALUE 'phone';
  ALTER TYPE "public"."enum_posts_blocks_cards_grid_items_icon" ADD VALUE 'mail';
  ALTER TYPE "public"."enum_posts_blocks_cards_grid_items_icon" ADD VALUE 'funnel';
  ALTER TYPE "public"."enum_posts_blocks_cards_grid_items_icon" ADD VALUE 'trending-up';
  ALTER TYPE "public"."enum__posts_v_blocks_cards_grid_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum__posts_v_blocks_cards_grid_items_icon" ADD VALUE 'pen-line';
  ALTER TYPE "public"."enum__posts_v_blocks_cards_grid_items_icon" ADD VALUE 'signpost';
  ALTER TYPE "public"."enum__posts_v_blocks_cards_grid_items_icon" ADD VALUE 'chart-line';
  ALTER TYPE "public"."enum__posts_v_blocks_cards_grid_items_icon" ADD VALUE 'phone';
  ALTER TYPE "public"."enum__posts_v_blocks_cards_grid_items_icon" ADD VALUE 'mail';
  ALTER TYPE "public"."enum__posts_v_blocks_cards_grid_items_icon" ADD VALUE 'funnel';
  ALTER TYPE "public"."enum__posts_v_blocks_cards_grid_items_icon" ADD VALUE 'trending-up';
  ALTER TYPE "public"."enum_gsec_blocks_cards_grid_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_gsec_blocks_cards_grid_items_icon" ADD VALUE 'pen-line';
  ALTER TYPE "public"."enum_gsec_blocks_cards_grid_items_icon" ADD VALUE 'signpost';
  ALTER TYPE "public"."enum_gsec_blocks_cards_grid_items_icon" ADD VALUE 'chart-line';
  ALTER TYPE "public"."enum_gsec_blocks_cards_grid_items_icon" ADD VALUE 'phone';
  ALTER TYPE "public"."enum_gsec_blocks_cards_grid_items_icon" ADD VALUE 'mail';
  ALTER TYPE "public"."enum_gsec_blocks_cards_grid_items_icon" ADD VALUE 'funnel';
  ALTER TYPE "public"."enum_gsec_blocks_cards_grid_items_icon" ADD VALUE 'trending-up';
  ALTER TYPE "public"."enum__gsec_v_blocks_cards_grid_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum__gsec_v_blocks_cards_grid_items_icon" ADD VALUE 'pen-line';
  ALTER TYPE "public"."enum__gsec_v_blocks_cards_grid_items_icon" ADD VALUE 'signpost';
  ALTER TYPE "public"."enum__gsec_v_blocks_cards_grid_items_icon" ADD VALUE 'chart-line';
  ALTER TYPE "public"."enum__gsec_v_blocks_cards_grid_items_icon" ADD VALUE 'phone';
  ALTER TYPE "public"."enum__gsec_v_blocks_cards_grid_items_icon" ADD VALUE 'mail';
  ALTER TYPE "public"."enum__gsec_v_blocks_cards_grid_items_icon" ADD VALUE 'funnel';
  ALTER TYPE "public"."enum__gsec_v_blocks_cards_grid_items_icon" ADD VALUE 'trending-up';
  ALTER TYPE "public"."enum_presets_blocks_cards_grid_items_icon" ADD VALUE 'mic';
  ALTER TYPE "public"."enum_presets_blocks_cards_grid_items_icon" ADD VALUE 'pen-line';
  ALTER TYPE "public"."enum_presets_blocks_cards_grid_items_icon" ADD VALUE 'signpost';
  ALTER TYPE "public"."enum_presets_blocks_cards_grid_items_icon" ADD VALUE 'chart-line';
  ALTER TYPE "public"."enum_presets_blocks_cards_grid_items_icon" ADD VALUE 'phone';
  ALTER TYPE "public"."enum_presets_blocks_cards_grid_items_icon" ADD VALUE 'mail';
  ALTER TYPE "public"."enum_presets_blocks_cards_grid_items_icon" ADD VALUE 'funnel';
  ALTER TYPE "public"."enum_presets_blocks_cards_grid_items_icon" ADD VALUE 'trending-up';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "page_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE text;
  DROP TYPE "public"."enum_page_blocks_cards_grid_items_icon";
  CREATE TYPE "public"."enum_page_blocks_cards_grid_items_icon" AS ENUM('map', 'clock', 'zap', 'activity', 'layout-grid', 'sparkles', 'file-text', 'users', 'bar-chart-3', 'plug', 'shield', 'git-branch', 'gauge', 'bell', 'layers', 'workflow', 'calendar', 'compass', 'target', 'wand-2', 'star', 'hourglass', 'lightning', 'lightbulb', 'monitor', 'notification-box');
  ALTER TABLE "page_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE "public"."enum_page_blocks_cards_grid_items_icon" USING "icon"::"public"."enum_page_blocks_cards_grid_items_icon";
  ALTER TABLE "_page_v_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE text;
  DROP TYPE "public"."enum__page_v_blocks_cards_grid_items_icon";
  CREATE TYPE "public"."enum__page_v_blocks_cards_grid_items_icon" AS ENUM('map', 'clock', 'zap', 'activity', 'layout-grid', 'sparkles', 'file-text', 'users', 'bar-chart-3', 'plug', 'shield', 'git-branch', 'gauge', 'bell', 'layers', 'workflow', 'calendar', 'compass', 'target', 'wand-2', 'star', 'hourglass', 'lightning', 'lightbulb', 'monitor', 'notification-box');
  ALTER TABLE "_page_v_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE "public"."enum__page_v_blocks_cards_grid_items_icon" USING "icon"::"public"."enum__page_v_blocks_cards_grid_items_icon";
  ALTER TABLE "posts_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE text;
  DROP TYPE "public"."enum_posts_blocks_cards_grid_items_icon";
  CREATE TYPE "public"."enum_posts_blocks_cards_grid_items_icon" AS ENUM('map', 'clock', 'zap', 'activity', 'layout-grid', 'sparkles', 'file-text', 'users', 'bar-chart-3', 'plug', 'shield', 'git-branch', 'gauge', 'bell', 'layers', 'workflow', 'calendar', 'compass', 'target', 'wand-2', 'star', 'hourglass', 'lightning', 'lightbulb', 'monitor', 'notification-box');
  ALTER TABLE "posts_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE "public"."enum_posts_blocks_cards_grid_items_icon" USING "icon"::"public"."enum_posts_blocks_cards_grid_items_icon";
  ALTER TABLE "_posts_v_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE text;
  DROP TYPE "public"."enum__posts_v_blocks_cards_grid_items_icon";
  CREATE TYPE "public"."enum__posts_v_blocks_cards_grid_items_icon" AS ENUM('map', 'clock', 'zap', 'activity', 'layout-grid', 'sparkles', 'file-text', 'users', 'bar-chart-3', 'plug', 'shield', 'git-branch', 'gauge', 'bell', 'layers', 'workflow', 'calendar', 'compass', 'target', 'wand-2', 'star', 'hourglass', 'lightning', 'lightbulb', 'monitor', 'notification-box');
  ALTER TABLE "_posts_v_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE "public"."enum__posts_v_blocks_cards_grid_items_icon" USING "icon"::"public"."enum__posts_v_blocks_cards_grid_items_icon";
  ALTER TABLE "gsec_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE text;
  DROP TYPE "public"."enum_gsec_blocks_cards_grid_items_icon";
  CREATE TYPE "public"."enum_gsec_blocks_cards_grid_items_icon" AS ENUM('map', 'clock', 'zap', 'activity', 'layout-grid', 'sparkles', 'file-text', 'users', 'bar-chart-3', 'plug', 'shield', 'git-branch', 'gauge', 'bell', 'layers', 'workflow', 'calendar', 'compass', 'target', 'wand-2', 'star', 'hourglass', 'lightning', 'lightbulb', 'monitor', 'notification-box');
  ALTER TABLE "gsec_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE "public"."enum_gsec_blocks_cards_grid_items_icon" USING "icon"::"public"."enum_gsec_blocks_cards_grid_items_icon";
  ALTER TABLE "_gsec_v_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE text;
  DROP TYPE "public"."enum__gsec_v_blocks_cards_grid_items_icon";
  CREATE TYPE "public"."enum__gsec_v_blocks_cards_grid_items_icon" AS ENUM('map', 'clock', 'zap', 'activity', 'layout-grid', 'sparkles', 'file-text', 'users', 'bar-chart-3', 'plug', 'shield', 'git-branch', 'gauge', 'bell', 'layers', 'workflow', 'calendar', 'compass', 'target', 'wand-2', 'star', 'hourglass', 'lightning', 'lightbulb', 'monitor', 'notification-box');
  ALTER TABLE "_gsec_v_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE "public"."enum__gsec_v_blocks_cards_grid_items_icon" USING "icon"::"public"."enum__gsec_v_blocks_cards_grid_items_icon";
  ALTER TABLE "presets_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE text;
  DROP TYPE "public"."enum_presets_blocks_cards_grid_items_icon";
  CREATE TYPE "public"."enum_presets_blocks_cards_grid_items_icon" AS ENUM('map', 'clock', 'zap', 'activity', 'layout-grid', 'sparkles', 'file-text', 'users', 'bar-chart-3', 'plug', 'shield', 'git-branch', 'gauge', 'bell', 'layers', 'workflow', 'calendar', 'compass', 'target', 'wand-2', 'star', 'hourglass', 'lightning', 'lightbulb', 'monitor', 'notification-box');
  ALTER TABLE "presets_blocks_cards_grid_items" ALTER COLUMN "icon" SET DATA TYPE "public"."enum_presets_blocks_cards_grid_items_icon" USING "icon"::"public"."enum_presets_blocks_cards_grid_items_icon";`)
}
