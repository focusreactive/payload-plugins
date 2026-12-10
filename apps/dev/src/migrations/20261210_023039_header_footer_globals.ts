import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`presets_blocks_social_links_links\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`platform\` text NOT NULL,
  	\`url\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets_blocks_social_links\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_social_links_links_order_idx\` ON \`presets_blocks_social_links_links\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_social_links_links_parent_id_idx\` ON \`presets_blocks_social_links_links\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_social_links\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_social_links_order_idx\` ON \`presets_blocks_social_links\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_social_links_parent_id_idx\` ON \`presets_blocks_social_links\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_social_links_path_idx\` ON \`presets_blocks_social_links\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_newsletter\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_newsletter_order_idx\` ON \`presets_blocks_newsletter\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_newsletter_parent_id_idx\` ON \`presets_blocks_newsletter\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_newsletter_path_idx\` ON \`presets_blocks_newsletter\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_newsletter_locales\` (
  	\`heading\` text NOT NULL,
  	\`description\` text,
  	\`button_label\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets_blocks_newsletter\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`presets_blocks_newsletter_locales_locale_parent_id_unique\` ON \`presets_blocks_newsletter_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_footer_text\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`presets_blocks_footer_text_order_idx\` ON \`presets_blocks_footer_text\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_footer_text_parent_id_idx\` ON \`presets_blocks_footer_text\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`presets_blocks_footer_text_path_idx\` ON \`presets_blocks_footer_text\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`presets_blocks_footer_text_locales\` (
  	\`content\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`presets_blocks_footer_text\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`presets_blocks_footer_text_locales_locale_parent_id_unique\` ON \`presets_blocks_footer_text_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`header_nav_children\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`label\` text NOT NULL,
  	\`link\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`header_nav\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`header_nav_children_order_idx\` ON \`header_nav_children\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`header_nav_children_parent_id_idx\` ON \`header_nav_children\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`header_nav_children_locale_idx\` ON \`header_nav_children\` (\`_locale\`);`)
  await db.run(sql`CREATE TABLE \`header_nav\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`label\` text NOT NULL,
  	\`link\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`header\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`header_nav_order_idx\` ON \`header_nav\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`header_nav_parent_id_idx\` ON \`header_nav\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`header_nav_locale_idx\` ON \`header_nav\` (\`_locale\`);`)
  await db.run(sql`CREATE TABLE \`header_locales\` (
  	\`cta_label\` text,
  	\`announcement\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`header\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`header_locales_locale_parent_id_unique\` ON \`header_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`footer_columns_links\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`label\` text NOT NULL,
  	\`link\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`footer_columns\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`footer_columns_links_order_idx\` ON \`footer_columns_links\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`footer_columns_links_parent_id_idx\` ON \`footer_columns_links\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`footer_columns_links_locale_idx\` ON \`footer_columns_links\` (\`_locale\`);`)
  await db.run(sql`CREATE TABLE \`footer_columns\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`title\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`footer\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`footer_columns_order_idx\` ON \`footer_columns\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`footer_columns_parent_id_idx\` ON \`footer_columns\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`footer_columns_locale_idx\` ON \`footer_columns\` (\`_locale\`);`)
  await db.run(sql`CREATE TABLE \`footer_blocks_social_links_links\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`platform\` text NOT NULL,
  	\`url\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`footer_blocks_social_links\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`footer_blocks_social_links_links_order_idx\` ON \`footer_blocks_social_links_links\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`footer_blocks_social_links_links_parent_id_idx\` ON \`footer_blocks_social_links_links\` (\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`footer_blocks_social_links\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`footer\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`footer_blocks_social_links_order_idx\` ON \`footer_blocks_social_links\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`footer_blocks_social_links_parent_id_idx\` ON \`footer_blocks_social_links\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`footer_blocks_social_links_path_idx\` ON \`footer_blocks_social_links\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`footer_blocks_newsletter\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`footer\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`footer_blocks_newsletter_order_idx\` ON \`footer_blocks_newsletter\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`footer_blocks_newsletter_parent_id_idx\` ON \`footer_blocks_newsletter\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`footer_blocks_newsletter_path_idx\` ON \`footer_blocks_newsletter\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`footer_blocks_newsletter_locales\` (
  	\`heading\` text NOT NULL,
  	\`description\` text,
  	\`button_label\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`footer_blocks_newsletter\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`footer_blocks_newsletter_locales_locale_parent_id_unique\` ON \`footer_blocks_newsletter_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`footer_blocks_footer_text\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`footer\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE INDEX \`footer_blocks_footer_text_order_idx\` ON \`footer_blocks_footer_text\` (\`_order\`);`)
  await db.run(sql`CREATE INDEX \`footer_blocks_footer_text_parent_id_idx\` ON \`footer_blocks_footer_text\` (\`_parent_id\`);`)
  await db.run(sql`CREATE INDEX \`footer_blocks_footer_text_path_idx\` ON \`footer_blocks_footer_text\` (\`_path\`);`)
  await db.run(sql`CREATE TABLE \`footer_blocks_footer_text_locales\` (
  	\`content\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` text NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`footer_blocks_footer_text\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`footer_blocks_footer_text_locales_locale_parent_id_unique\` ON \`footer_blocks_footer_text_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`CREATE TABLE \`footer\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`updated_at\` text,
  	\`created_at\` text
  );
  `)
  await db.run(sql`CREATE TABLE \`footer_locales\` (
  	\`legal\` text,
  	\`copyright\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`_locale\` text NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`footer\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(sql`CREATE UNIQUE INDEX \`footer_locales_locale_parent_id_unique\` ON \`footer_locales\` (\`_locale\`,\`_parent_id\`);`)
  await db.run(sql`ALTER TABLE \`header\` ADD \`logo_id\` integer REFERENCES media(id);`)
  await db.run(sql`ALTER TABLE \`header\` ADD \`cta_link\` text;`)
  await db.run(sql`CREATE INDEX \`header_logo_idx\` ON \`header\` (\`logo_id\`);`)
  await db.run(sql`ALTER TABLE \`header\` DROP COLUMN \`name\`;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`presets_blocks_social_links_links\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_social_links\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_newsletter\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_newsletter_locales\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_footer_text\`;`)
  await db.run(sql`DROP TABLE \`presets_blocks_footer_text_locales\`;`)
  await db.run(sql`DROP TABLE \`header_nav_children\`;`)
  await db.run(sql`DROP TABLE \`header_nav\`;`)
  await db.run(sql`DROP TABLE \`header_locales\`;`)
  await db.run(sql`DROP TABLE \`footer_columns_links\`;`)
  await db.run(sql`DROP TABLE \`footer_columns\`;`)
  await db.run(sql`DROP TABLE \`footer_blocks_social_links_links\`;`)
  await db.run(sql`DROP TABLE \`footer_blocks_social_links\`;`)
  await db.run(sql`DROP TABLE \`footer_blocks_newsletter\`;`)
  await db.run(sql`DROP TABLE \`footer_blocks_newsletter_locales\`;`)
  await db.run(sql`DROP TABLE \`footer_blocks_footer_text\`;`)
  await db.run(sql`DROP TABLE \`footer_blocks_footer_text_locales\`;`)
  await db.run(sql`DROP TABLE \`footer\`;`)
  await db.run(sql`DROP TABLE \`footer_locales\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_header\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`name\` text NOT NULL,
  	\`updated_at\` text,
  	\`created_at\` text
  );
  `)
  await db.run(sql`INSERT INTO \`__new_header\`("id", "name", "updated_at", "created_at") SELECT "id", '', "updated_at", "created_at" FROM \`header\`;`)
  await db.run(sql`DROP TABLE \`header\`;`)
  await db.run(sql`ALTER TABLE \`__new_header\` RENAME TO \`header\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
}
