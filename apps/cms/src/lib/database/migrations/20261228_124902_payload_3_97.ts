import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "page_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "page_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk";
  
  ALTER TABLE "page_blocks_testimonials_list" DROP CONSTRAINT "page_blocks_testimonials_list_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_page_v_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "_page_v_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk";
  
  ALTER TABLE "_page_v_blocks_testimonials_list" DROP CONSTRAINT "_page_v_blocks_testimonials_list_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_page_v_blocks_cards_grid" DROP CONSTRAINT "_page_v_blocks_cards_grid_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_page_v_blocks_newsletter" DROP CONSTRAINT "_page_v_blocks_newsletter_section_background_media_id_media_id_fk";
  
  ALTER TABLE "posts_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "posts_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk";
  
  ALTER TABLE "posts_blocks_testimonials_list" DROP CONSTRAINT "posts_blocks_testimonials_list_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_posts_v_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "_posts_v_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk";
  
  ALTER TABLE "_posts_v_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "_posts_v_blocks_testimonials_list_testimonial_items_parent_id_fk";
  
  ALTER TABLE "_posts_v_blocks_testimonials_list" DROP CONSTRAINT "_posts_v_blocks_testimonials_list_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_posts_v_blocks_cards_grid" DROP CONSTRAINT "_posts_v_blocks_cards_grid_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_posts_v_blocks_carousel" DROP CONSTRAINT "_posts_v_blocks_carousel_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_posts_v_blocks_cta_band" DROP CONSTRAINT "_posts_v_blocks_cta_band_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_posts_v_blocks_newsletter" DROP CONSTRAINT "_posts_v_blocks_newsletter_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_posts_v_blocks_raw_html" DROP CONSTRAINT "_posts_v_blocks_raw_html_section_background_media_id_media_id_fk";
  
  ALTER TABLE "gsec_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "gsec_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk";
  
  ALTER TABLE "gsec_blocks_testimonials_list" DROP CONSTRAINT "gsec_blocks_testimonials_list_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_gsec_v_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "_gsec_v_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk";
  
  ALTER TABLE "_gsec_v_blocks_testimonials_list" DROP CONSTRAINT "_gsec_v_blocks_testimonials_list_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_gsec_v_blocks_cards_grid" DROP CONSTRAINT "_gsec_v_blocks_cards_grid_section_background_media_id_media_id_fk";
  
  ALTER TABLE "_gsec_v_blocks_newsletter" DROP CONSTRAINT "_gsec_v_blocks_newsletter_section_background_media_id_media_id_fk";
  
  ALTER TABLE "presets_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "presets_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk";
  
  ALTER TABLE "presets_blocks_testimonials_list" DROP CONSTRAINT "presets_blocks_testimonials_list_section_background_media_id_media_id_fk";
  
  ALTER TABLE "presets_blocks_cards_grid" DROP CONSTRAINT "presets_blocks_cards_grid_section_background_media_id_media_id_fk";
  
  ALTER TABLE "presets_blocks_newsletter" DROP CONSTRAINT "presets_blocks_newsletter_section_background_media_id_media_id_fk";
  
  DROP INDEX "_page_v_blocks_testimonials_list_testimonial_items_parent_id_idx";
  DROP INDEX "_posts_v_blocks_testimonials_list_testimonial_items_parent_id_idx";
  DROP INDEX "_gsec_v_blocks_testimonials_list_testimonial_items_parent_id_idx";
  DROP INDEX "presets_blocks_testimonials_list_testimonial_items_parent_id_idx";
  ALTER TABLE "page_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "page_blocks_testimonials_list_testimonial_items_tes_924e3f77_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_blocks_testimonials_list" ADD CONSTRAINT "page_blocks_testimonials_list_section_background_me_bd7bfd04_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_page_v_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "_page_v_blocks_testimonials_list_testimonial_items__0e839ce9_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_page_v_blocks_testimonials_list" ADD CONSTRAINT "_page_v_blocks_testimonials_list_section_background_95e8c846_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_page_v_blocks_cards_grid" ADD CONSTRAINT "_page_v_blocks_cards_grid_section_background_media__4ffa398f_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_page_v_blocks_newsletter" ADD CONSTRAINT "_page_v_blocks_newsletter_section_background_media__a3703ad4_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "posts_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "posts_blocks_testimonials_list_testimonial_items_te_4c958305_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "posts_blocks_testimonials_list" ADD CONSTRAINT "posts_blocks_testimonials_list_section_background_m_ea72069a_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "_posts_v_blocks_testimonials_list_testimonial_items_a8226221_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_posts_v_blocks_testimonials_list"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "_posts_v_blocks_testimonials_list_testimonial_items_197644a5_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_testimonials_list" ADD CONSTRAINT "_posts_v_blocks_testimonials_list_section_backgroun_df52e8ba_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_cards_grid" ADD CONSTRAINT "_posts_v_blocks_cards_grid_section_background_media_2bcd19eb_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_carousel" ADD CONSTRAINT "_posts_v_blocks_carousel_section_background_media_i_d44c0f35_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_cta_band" ADD CONSTRAINT "_posts_v_blocks_cta_band_section_background_media_i_8782a05b_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_newsletter" ADD CONSTRAINT "_posts_v_blocks_newsletter_section_background_media_7a0c4990_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_raw_html" ADD CONSTRAINT "_posts_v_blocks_raw_html_section_background_media_i_ea2503c9_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gsec_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "gsec_blocks_testimonials_list_testimonial_items_tes_9a8c5868_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gsec_blocks_testimonials_list" ADD CONSTRAINT "gsec_blocks_testimonials_list_section_background_me_bfc86e03_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gsec_v_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "_gsec_v_blocks_testimonials_list_testimonial_items__4905703e_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gsec_v_blocks_testimonials_list" ADD CONSTRAINT "_gsec_v_blocks_testimonials_list_section_background_76a7da59_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gsec_v_blocks_cards_grid" ADD CONSTRAINT "_gsec_v_blocks_cards_grid_section_background_media__d0be3f82_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gsec_v_blocks_newsletter" ADD CONSTRAINT "_gsec_v_blocks_newsletter_section_background_media__238d1115_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "presets_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "presets_blocks_testimonials_list_testimonial_items__f90c9898_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "presets_blocks_testimonials_list" ADD CONSTRAINT "presets_blocks_testimonials_list_section_background_787b16b3_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "presets_blocks_cards_grid" ADD CONSTRAINT "presets_blocks_cards_grid_section_background_media__be967d40_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "presets_blocks_newsletter" ADD CONSTRAINT "presets_blocks_newsletter_section_background_media__43da8fab_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "media_locales_parent_id_idx" ON "media_locales" USING btree ("_parent_id");
  CREATE INDEX "page_locales_parent_id_idx" ON "page_locales" USING btree ("_parent_id");
  CREATE INDEX "_page_v_blocks_testimonials_list_testimonial_items_8509eb8d_idx" ON "_page_v_blocks_testimonials_list_testimonial_items" USING btree ("_parent_id");
  CREATE INDEX "_page_v_locales_parent_id_idx" ON "_page_v_locales" USING btree ("_parent_id");
  CREATE INDEX "testimonials_locales_parent_id_idx" ON "testimonials_locales" USING btree ("_parent_id");
  CREATE INDEX "categories_locales_parent_id_idx" ON "categories_locales" USING btree ("_parent_id");
  CREATE INDEX "posts_locales_parent_id_idx" ON "posts_locales" USING btree ("_parent_id");
  CREATE INDEX "_posts_v_blocks_testimonials_list_testimonial_item_6be0aa69_idx" ON "_posts_v_blocks_testimonials_list_testimonial_items" USING btree ("_parent_id");
  CREATE INDEX "_posts_v_locales_parent_id_idx" ON "_posts_v_locales" USING btree ("_parent_id");
  CREATE INDEX "footer_locales_parent_id_idx" ON "footer_locales" USING btree ("_parent_id");
  CREATE INDEX "_footer_v_locales_parent_id_idx" ON "_footer_v_locales" USING btree ("_parent_id");
  CREATE INDEX "_gsec_v_blocks_testimonials_list_testimonial_items_6d34d66a_idx" ON "_gsec_v_blocks_testimonials_list_testimonial_items" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_hero_locales_parent_id_idx" ON "presets_blocks_hero_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_content_locales_parent_id_idx" ON "presets_blocks_content_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_faq_locales_parent_id_idx" ON "presets_blocks_faq_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_testimonials_list_testimonial_items_e4b9a818_idx" ON "presets_blocks_testimonials_list_testimonial_items" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_testimonials_list_locales_parent_id_idx" ON "presets_blocks_testimonials_list_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_cards_grid_locales_parent_id_idx" ON "presets_blocks_cards_grid_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_carousel_locales_parent_id_idx" ON "presets_blocks_carousel_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_logos_locales_parent_id_idx" ON "presets_blocks_logos_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_chart_ranges_data_points_locales_parent_i_idx" ON "presets_blocks_chart_ranges_data_points_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_chart_ranges_locales_parent_id_idx" ON "presets_blocks_chart_ranges_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_chart_locales_parent_id_idx" ON "presets_blocks_chart_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_cta_band_locales_parent_id_idx" ON "presets_blocks_cta_band_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_newsletter_locales_parent_id_idx" ON "presets_blocks_newsletter_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_raw_html_locales_parent_id_idx" ON "presets_blocks_raw_html_locales" USING btree ("_parent_id");
  CREATE INDEX "presets_locales_parent_id_idx" ON "presets_locales" USING btree ("_parent_id");
  CREATE INDEX "page_templates_locales_parent_id_idx" ON "page_templates_locales" USING btree ("_parent_id");
  CREATE INDEX "redirects_locales_parent_id_idx" ON "redirects_locales" USING btree ("_parent_id");
  CREATE INDEX "site_settings_locales_parent_id_idx" ON "site_settings_locales" USING btree ("_parent_id");
  CREATE INDEX "_site_settings_v_locales_parent_id_idx" ON "_site_settings_v_locales" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "page_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "page_blocks_testimonials_list_testimonial_items_tes_924e3f77_fk";
  
  ALTER TABLE "page_blocks_testimonials_list" DROP CONSTRAINT "page_blocks_testimonials_list_section_background_me_bd7bfd04_fk";
  
  ALTER TABLE "_page_v_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "_page_v_blocks_testimonials_list_testimonial_items__0e839ce9_fk";
  
  ALTER TABLE "_page_v_blocks_testimonials_list" DROP CONSTRAINT "_page_v_blocks_testimonials_list_section_background_95e8c846_fk";
  
  ALTER TABLE "_page_v_blocks_cards_grid" DROP CONSTRAINT "_page_v_blocks_cards_grid_section_background_media__4ffa398f_fk";
  
  ALTER TABLE "_page_v_blocks_newsletter" DROP CONSTRAINT "_page_v_blocks_newsletter_section_background_media__a3703ad4_fk";
  
  ALTER TABLE "posts_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "posts_blocks_testimonials_list_testimonial_items_te_4c958305_fk";
  
  ALTER TABLE "posts_blocks_testimonials_list" DROP CONSTRAINT "posts_blocks_testimonials_list_section_background_m_ea72069a_fk";
  
  ALTER TABLE "_posts_v_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "_posts_v_blocks_testimonials_list_testimonial_items_a8226221_fk";
  
  ALTER TABLE "_posts_v_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "_posts_v_blocks_testimonials_list_testimonial_items_197644a5_fk";
  
  ALTER TABLE "_posts_v_blocks_testimonials_list" DROP CONSTRAINT "_posts_v_blocks_testimonials_list_section_backgroun_df52e8ba_fk";
  
  ALTER TABLE "_posts_v_blocks_cards_grid" DROP CONSTRAINT "_posts_v_blocks_cards_grid_section_background_media_2bcd19eb_fk";
  
  ALTER TABLE "_posts_v_blocks_carousel" DROP CONSTRAINT "_posts_v_blocks_carousel_section_background_media_i_d44c0f35_fk";
  
  ALTER TABLE "_posts_v_blocks_cta_band" DROP CONSTRAINT "_posts_v_blocks_cta_band_section_background_media_i_8782a05b_fk";
  
  ALTER TABLE "_posts_v_blocks_newsletter" DROP CONSTRAINT "_posts_v_blocks_newsletter_section_background_media_7a0c4990_fk";
  
  ALTER TABLE "_posts_v_blocks_raw_html" DROP CONSTRAINT "_posts_v_blocks_raw_html_section_background_media_i_ea2503c9_fk";
  
  ALTER TABLE "gsec_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "gsec_blocks_testimonials_list_testimonial_items_tes_9a8c5868_fk";
  
  ALTER TABLE "gsec_blocks_testimonials_list" DROP CONSTRAINT "gsec_blocks_testimonials_list_section_background_me_bfc86e03_fk";
  
  ALTER TABLE "_gsec_v_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "_gsec_v_blocks_testimonials_list_testimonial_items__4905703e_fk";
  
  ALTER TABLE "_gsec_v_blocks_testimonials_list" DROP CONSTRAINT "_gsec_v_blocks_testimonials_list_section_background_76a7da59_fk";
  
  ALTER TABLE "_gsec_v_blocks_cards_grid" DROP CONSTRAINT "_gsec_v_blocks_cards_grid_section_background_media__d0be3f82_fk";
  
  ALTER TABLE "_gsec_v_blocks_newsletter" DROP CONSTRAINT "_gsec_v_blocks_newsletter_section_background_media__238d1115_fk";
  
  ALTER TABLE "presets_blocks_testimonials_list_testimonial_items" DROP CONSTRAINT "presets_blocks_testimonials_list_testimonial_items__f90c9898_fk";
  
  ALTER TABLE "presets_blocks_testimonials_list" DROP CONSTRAINT "presets_blocks_testimonials_list_section_background_787b16b3_fk";
  
  ALTER TABLE "presets_blocks_cards_grid" DROP CONSTRAINT "presets_blocks_cards_grid_section_background_media__be967d40_fk";
  
  ALTER TABLE "presets_blocks_newsletter" DROP CONSTRAINT "presets_blocks_newsletter_section_background_media__43da8fab_fk";
  
  DROP INDEX "media_locales_parent_id_idx";
  DROP INDEX "page_locales_parent_id_idx";
  DROP INDEX "_page_v_blocks_testimonials_list_testimonial_items_8509eb8d_idx";
  DROP INDEX "_page_v_locales_parent_id_idx";
  DROP INDEX "testimonials_locales_parent_id_idx";
  DROP INDEX "categories_locales_parent_id_idx";
  DROP INDEX "posts_locales_parent_id_idx";
  DROP INDEX "_posts_v_blocks_testimonials_list_testimonial_item_6be0aa69_idx";
  DROP INDEX "_posts_v_locales_parent_id_idx";
  DROP INDEX "footer_locales_parent_id_idx";
  DROP INDEX "_footer_v_locales_parent_id_idx";
  DROP INDEX "_gsec_v_blocks_testimonials_list_testimonial_items_6d34d66a_idx";
  DROP INDEX "presets_blocks_hero_locales_parent_id_idx";
  DROP INDEX "presets_blocks_content_locales_parent_id_idx";
  DROP INDEX "presets_blocks_faq_locales_parent_id_idx";
  DROP INDEX "presets_blocks_testimonials_list_testimonial_items_e4b9a818_idx";
  DROP INDEX "presets_blocks_testimonials_list_locales_parent_id_idx";
  DROP INDEX "presets_blocks_cards_grid_locales_parent_id_idx";
  DROP INDEX "presets_blocks_carousel_locales_parent_id_idx";
  DROP INDEX "presets_blocks_logos_locales_parent_id_idx";
  DROP INDEX "presets_blocks_chart_ranges_data_points_locales_parent_i_idx";
  DROP INDEX "presets_blocks_chart_ranges_locales_parent_id_idx";
  DROP INDEX "presets_blocks_chart_locales_parent_id_idx";
  DROP INDEX "presets_blocks_cta_band_locales_parent_id_idx";
  DROP INDEX "presets_blocks_newsletter_locales_parent_id_idx";
  DROP INDEX "presets_blocks_raw_html_locales_parent_id_idx";
  DROP INDEX "presets_locales_parent_id_idx";
  DROP INDEX "page_templates_locales_parent_id_idx";
  DROP INDEX "redirects_locales_parent_id_idx";
  DROP INDEX "site_settings_locales_parent_id_idx";
  DROP INDEX "_site_settings_v_locales_parent_id_idx";
  ALTER TABLE "page_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "page_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "page_blocks_testimonials_list" ADD CONSTRAINT "page_blocks_testimonials_list_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_page_v_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "_page_v_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_page_v_blocks_testimonials_list" ADD CONSTRAINT "_page_v_blocks_testimonials_list_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_page_v_blocks_cards_grid" ADD CONSTRAINT "_page_v_blocks_cards_grid_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_page_v_blocks_newsletter" ADD CONSTRAINT "_page_v_blocks_newsletter_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "posts_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "posts_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "posts_blocks_testimonials_list" ADD CONSTRAINT "posts_blocks_testimonials_list_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "_posts_v_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "_posts_v_blocks_testimonials_list_testimonial_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_posts_v_blocks_testimonials_list"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_testimonials_list" ADD CONSTRAINT "_posts_v_blocks_testimonials_list_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_cards_grid" ADD CONSTRAINT "_posts_v_blocks_cards_grid_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_carousel" ADD CONSTRAINT "_posts_v_blocks_carousel_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_cta_band" ADD CONSTRAINT "_posts_v_blocks_cta_band_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_newsletter" ADD CONSTRAINT "_posts_v_blocks_newsletter_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_posts_v_blocks_raw_html" ADD CONSTRAINT "_posts_v_blocks_raw_html_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gsec_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "gsec_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "gsec_blocks_testimonials_list" ADD CONSTRAINT "gsec_blocks_testimonials_list_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gsec_v_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "_gsec_v_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gsec_v_blocks_testimonials_list" ADD CONSTRAINT "_gsec_v_blocks_testimonials_list_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gsec_v_blocks_cards_grid" ADD CONSTRAINT "_gsec_v_blocks_cards_grid_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_gsec_v_blocks_newsletter" ADD CONSTRAINT "_gsec_v_blocks_newsletter_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "presets_blocks_testimonials_list_testimonial_items" ADD CONSTRAINT "presets_blocks_testimonials_list_testimonial_items_testimonial_id_testimonials_id_fk" FOREIGN KEY ("testimonial_id") REFERENCES "public"."testimonials"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "presets_blocks_testimonials_list" ADD CONSTRAINT "presets_blocks_testimonials_list_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "presets_blocks_cards_grid" ADD CONSTRAINT "presets_blocks_cards_grid_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "presets_blocks_newsletter" ADD CONSTRAINT "presets_blocks_newsletter_section_background_media_id_media_id_fk" FOREIGN KEY ("section_background_media_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  CREATE INDEX "_page_v_blocks_testimonials_list_testimonial_items_parent_id_idx" ON "_page_v_blocks_testimonials_list_testimonial_items" USING btree ("_parent_id");
  CREATE INDEX "_posts_v_blocks_testimonials_list_testimonial_items_parent_id_idx" ON "_posts_v_blocks_testimonials_list_testimonial_items" USING btree ("_parent_id");
  CREATE INDEX "_gsec_v_blocks_testimonials_list_testimonial_items_parent_id_idx" ON "_gsec_v_blocks_testimonials_list_testimonial_items" USING btree ("_parent_id");
  CREATE INDEX "presets_blocks_testimonials_list_testimonial_items_parent_id_idx" ON "presets_blocks_testimonials_list_testimonial_items" USING btree ("_parent_id");`)
}
