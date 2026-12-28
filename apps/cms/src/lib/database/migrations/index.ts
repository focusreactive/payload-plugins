import * as migration_20260525_110727_init from './20260525_110727_init';
import * as migration_20260604_101934_create_ab_experiments from './20260604_101934_create_ab_experiments';
import * as migration_20260611_185703_add_accent_ghost_link_appearances_to_link_field from './20260611_185703_add_accent_ghost_link_appearances_to_link_field';
import * as migration_20260611_193219_restructure_header_nav from './20260611_193219_restructure_header_nav';
import * as migration_20260611_211958_add_hero_variant_badge from './20260611_211958_add_hero_variant_badge';
import * as migration_20260611_225544_add_label_to_logos_field from './20260611_225544_add_label_to_logos_field';
import * as migration_20260611_234007_add_cards_grid_icon from './20260611_234007_add_cards_grid_icon';
import * as migration_20260612_000134_add_content_badge_actions from './20260612_000134_add_content_badge_actions';
import * as migration_20260612_001429_add_chart_block from './20260612_001429_add_chart_block';
import * as migration_20260612_002752_add_faq_badge_lead from './20260612_002752_add_faq_badge_lead';
import * as migration_20260612_003704_add_cta_band_block from './20260612_003704_add_cta_band_block';
import * as migration_20260612_004802_add_newsletter_block from './20260612_004802_add_newsletter_block';
import * as migration_20260612_010046_add_stats_block from './20260612_010046_add_stats_block';
import * as migration_20260612_011722_drop_old_footer_links_text from './20260612_011722_drop_old_footer_links_text';
import * as migration_20260612_084209_add_footer_link_groups_legal_links from './20260612_084209_add_footer_link_groups_legal_links';
import * as migration_20260612_183356_add_section_header_fields_to_blocks from './20260612_183356_add_section_header_fields_to_blocks';
import * as migration_20260612_195026_add_faq_cta_author_avatar_to_post_add_blog_badge_search_placeholder_to_global_settings from './20260612_195026_add_faq_cta_author_avatar_to_post_add_blog_badge_search_placeholder_to_global_settings';
import * as migration_20260614_113524_add_remaining_collections_to_mcp from './20260614_113524_add_remaining_collections_to_mcp';
import * as migration_20260616_160111_remove_hero_overlay from './20260616_160111_remove_hero_overlay';
import * as migration_20260616_164719_remove_media_background_hero_variant from './20260616_164719_remove_media_background_hero_variant';
import * as migration_20260616_175744_update_section_header_fields from './20260616_175744_update_section_header_fields';
import * as migration_20260616_181257_update_post_cta_headings from './20260616_181257_update_post_cta_headings';
import * as migration_20260616_182705_remove_links_and_text_blocks from './20260616_182705_remove_links_and_text_blocks';
import * as migration_20260617_104920_add_raw_html_block from './20260617_104920_add_raw_html_block';
import * as migration_20260618_200838_add_section_visibility_to_blocks from './20260618_200838_add_section_visibility_to_blocks';
import * as migration_20260619_011448_add_pgvector_embedding_column from './20260619_011448_add_pgvector_embedding_column';
import * as migration_20260622_105221_rename_copywrite from './20260622_105221_rename_copywrite';
import * as migration_20260628_193856_create_and_wire_global_section_collection from './20260628_193856_create_and_wire_global_section_collection';
import * as migration_20260630_154649_add_reading_time_to_posts from './20260630_154649_add_reading_time_to_posts';
import * as migration_20260706_095438_add_section_visibility_to_global_section_slot from './20260706_095438_add_section_visibility_to_global_section_slot';
import * as migration_20260708_183318_remove_aspect_ratio_from_unneccesary_blocks from './20260708_183318_remove_aspect_ratio_from_unneccesary_blocks';
import * as migration_20260713_155547_restructure_global_settings from './20260713_155547_restructure_global_settings';
import * as migration_20260805_120053_group_seo_defaults_under_og_and_x from './20260805_120053_group_seo_defaults_under_og_and_x';
import * as migration_20260812_125336_add_ab_pending_percentages_to_pages from './20260812_125336_add_ab_pending_percentages_to_pages';
import * as migration_20260923_132949_add_reset_password_requested_at from './20260923_132949_add_reset_password_requested_at';
import * as migration_20261001_143037_add_media_storage_prefix from './20261001_143037_add_media_storage_prefix';
import * as migration_20261012_110154_remove_author_required_flag_for_comment from './20261012_110154_remove_author_required_flag_for_comment';
import * as migration_20261028_134213_section_heading_group from './20261028_134213_section_heading_group';
import * as migration_20261028_134825_dedicated_page_hero from './20261028_134825_dedicated_page_hero';
import * as migration_20261106_113418_add_seo_keyphrases from './20261106_113418_add_seo_keyphrases';
import * as migration_20261112_171504_add_autosave_to_live_preview_collections from './20261112_171504_add_autosave_to_live_preview_collections';
import * as migration_20261117_123529_add_autosave_to_header_footer from './20261117_123529_add_autosave_to_header_footer';
import * as migration_20261120_165555_redesign_content_layout_footer_socials from './20261120_165555_redesign_content_layout_footer_socials';
import * as migration_20261123_105827_add_audit_log from './20261123_105827_add_audit_log';
import * as migration_20261125_170000_add_cadence_card_icons from './20261125_170000_add_cadence_card_icons';
import * as migration_20261125_180000_add_editor_role from './20261125_180000_add_editor_role';
import * as migration_20261125_180100_editor_friendly_choices from './20261125_180100_editor_friendly_choices';
import * as migration_20261125_180200_standard_link_field from './20261125_180200_standard_link_field';
import * as migration_20261125_180300_post_sections from './20261125_180300_post_sections';
import * as migration_20261203_093230_guard_policy from './20261203_093230_guard_policy';
import * as migration_20261205_133720_translator_runs from './20261205_133720_translator_runs';
import * as migration_20261206_120000_translator_row_links from './20261206_120000_translator_row_links';
import * as migration_20261207_120000_users_sso_subject from './20261207_120000_users_sso_subject';
import * as migration_20261209_094307_northline_card_icons from './20261209_094307_northline_card_icons';
import * as migration_20261209_124439_mcp_plugin_skills from './20261209_124439_mcp_plugin_skills';
import * as migration_20261210_092205_add_workflows from './20261210_092205_add_workflows';
import * as migration_20261223_143341_drop_translator_mcp_tools from './20261223_143341_drop_translator_mcp_tools';
import * as migration_20261223_155735_page_templates from './20261223_155735_page_templates';
import * as migration_20261228_124902_payload_3_97 from './20261228_124902_payload_3_97';

export const migrations = [
  {
    up: migration_20260525_110727_init.up,
    down: migration_20260525_110727_init.down,
    name: '20260525_110727_init',
  },
  {
    up: migration_20260604_101934_create_ab_experiments.up,
    down: migration_20260604_101934_create_ab_experiments.down,
    name: '20260604_101934_create_ab_experiments',
  },
  {
    up: migration_20260611_185703_add_accent_ghost_link_appearances_to_link_field.up,
    down: migration_20260611_185703_add_accent_ghost_link_appearances_to_link_field.down,
    name: '20260611_185703_add_accent_ghost_link_appearances_to_link_field',
  },
  {
    up: migration_20260611_193219_restructure_header_nav.up,
    down: migration_20260611_193219_restructure_header_nav.down,
    name: '20260611_193219_restructure_header_nav',
  },
  {
    up: migration_20260611_211958_add_hero_variant_badge.up,
    down: migration_20260611_211958_add_hero_variant_badge.down,
    name: '20260611_211958_add_hero_variant_badge',
  },
  {
    up: migration_20260611_225544_add_label_to_logos_field.up,
    down: migration_20260611_225544_add_label_to_logos_field.down,
    name: '20260611_225544_add_label_to_logos_field',
  },
  {
    up: migration_20260611_234007_add_cards_grid_icon.up,
    down: migration_20260611_234007_add_cards_grid_icon.down,
    name: '20260611_234007_add_cards_grid_icon',
  },
  {
    up: migration_20260612_000134_add_content_badge_actions.up,
    down: migration_20260612_000134_add_content_badge_actions.down,
    name: '20260612_000134_add_content_badge_actions',
  },
  {
    up: migration_20260612_001429_add_chart_block.up,
    down: migration_20260612_001429_add_chart_block.down,
    name: '20260612_001429_add_chart_block',
  },
  {
    up: migration_20260612_002752_add_faq_badge_lead.up,
    down: migration_20260612_002752_add_faq_badge_lead.down,
    name: '20260612_002752_add_faq_badge_lead',
  },
  {
    up: migration_20260612_003704_add_cta_band_block.up,
    down: migration_20260612_003704_add_cta_band_block.down,
    name: '20260612_003704_add_cta_band_block',
  },
  {
    up: migration_20260612_004802_add_newsletter_block.up,
    down: migration_20260612_004802_add_newsletter_block.down,
    name: '20260612_004802_add_newsletter_block',
  },
  {
    up: migration_20260612_010046_add_stats_block.up,
    down: migration_20260612_010046_add_stats_block.down,
    name: '20260612_010046_add_stats_block',
  },
  {
    up: migration_20260612_011722_drop_old_footer_links_text.up,
    down: migration_20260612_011722_drop_old_footer_links_text.down,
    name: '20260612_011722_drop_old_footer_links_text',
  },
  {
    up: migration_20260612_084209_add_footer_link_groups_legal_links.up,
    down: migration_20260612_084209_add_footer_link_groups_legal_links.down,
    name: '20260612_084209_add_footer_link_groups_legal_links',
  },
  {
    up: migration_20260612_183356_add_section_header_fields_to_blocks.up,
    down: migration_20260612_183356_add_section_header_fields_to_blocks.down,
    name: '20260612_183356_add_section_header_fields_to_blocks',
  },
  {
    up: migration_20260612_195026_add_faq_cta_author_avatar_to_post_add_blog_badge_search_placeholder_to_global_settings.up,
    down: migration_20260612_195026_add_faq_cta_author_avatar_to_post_add_blog_badge_search_placeholder_to_global_settings.down,
    name: '20260612_195026_add_faq_cta_author_avatar_to_post_add_blog_badge_search_placeholder_to_global_settings',
  },
  {
    up: migration_20260614_113524_add_remaining_collections_to_mcp.up,
    down: migration_20260614_113524_add_remaining_collections_to_mcp.down,
    name: '20260614_113524_add_remaining_collections_to_mcp',
  },
  {
    up: migration_20260616_160111_remove_hero_overlay.up,
    down: migration_20260616_160111_remove_hero_overlay.down,
    name: '20260616_160111_remove_hero_overlay',
  },
  {
    up: migration_20260616_164719_remove_media_background_hero_variant.up,
    down: migration_20260616_164719_remove_media_background_hero_variant.down,
    name: '20260616_164719_remove_media_background_hero_variant',
  },
  {
    up: migration_20260616_175744_update_section_header_fields.up,
    down: migration_20260616_175744_update_section_header_fields.down,
    name: '20260616_175744_update_section_header_fields',
  },
  {
    up: migration_20260616_181257_update_post_cta_headings.up,
    down: migration_20260616_181257_update_post_cta_headings.down,
    name: '20260616_181257_update_post_cta_headings',
  },
  {
    up: migration_20260616_182705_remove_links_and_text_blocks.up,
    down: migration_20260616_182705_remove_links_and_text_blocks.down,
    name: '20260616_182705_remove_links_and_text_blocks',
  },
  {
    up: migration_20260617_104920_add_raw_html_block.up,
    down: migration_20260617_104920_add_raw_html_block.down,
    name: '20260617_104920_add_raw_html_block',
  },
  {
    up: migration_20260618_200838_add_section_visibility_to_blocks.up,
    down: migration_20260618_200838_add_section_visibility_to_blocks.down,
    name: '20260618_200838_add_section_visibility_to_blocks',
  },
  {
    up: migration_20260619_011448_add_pgvector_embedding_column.up,
    down: migration_20260619_011448_add_pgvector_embedding_column.down,
    name: '20260619_011448_add_pgvector_embedding_column',
  },
  {
    up: migration_20260622_105221_rename_copywrite.up,
    down: migration_20260622_105221_rename_copywrite.down,
    name: '20260622_105221_rename_copywrite',
  },
  {
    up: migration_20260628_193856_create_and_wire_global_section_collection.up,
    down: migration_20260628_193856_create_and_wire_global_section_collection.down,
    name: '20260628_193856_create_and_wire_global_section_collection',
  },
  {
    up: migration_20260630_154649_add_reading_time_to_posts.up,
    down: migration_20260630_154649_add_reading_time_to_posts.down,
    name: '20260630_154649_add_reading_time_to_posts',
  },
  {
    up: migration_20260706_095438_add_section_visibility_to_global_section_slot.up,
    down: migration_20260706_095438_add_section_visibility_to_global_section_slot.down,
    name: '20260706_095438_add_section_visibility_to_global_section_slot',
  },
  {
    up: migration_20260708_183318_remove_aspect_ratio_from_unneccesary_blocks.up,
    down: migration_20260708_183318_remove_aspect_ratio_from_unneccesary_blocks.down,
    name: '20260708_183318_remove_aspect_ratio_from_unneccesary_blocks',
  },
  {
    up: migration_20260713_155547_restructure_global_settings.up,
    down: migration_20260713_155547_restructure_global_settings.down,
    name: '20260713_155547_restructure_global_settings',
  },
  {
    up: migration_20260805_120053_group_seo_defaults_under_og_and_x.up,
    down: migration_20260805_120053_group_seo_defaults_under_og_and_x.down,
    name: '20260805_120053_group_seo_defaults_under_og_and_x',
  },
  {
    up: migration_20260812_125336_add_ab_pending_percentages_to_pages.up,
    down: migration_20260812_125336_add_ab_pending_percentages_to_pages.down,
    name: '20260812_125336_add_ab_pending_percentages_to_pages',
  },
  {
    up: migration_20260923_132949_add_reset_password_requested_at.up,
    down: migration_20260923_132949_add_reset_password_requested_at.down,
    name: '20260923_132949_add_reset_password_requested_at',
  },
  {
    up: migration_20261001_143037_add_media_storage_prefix.up,
    down: migration_20261001_143037_add_media_storage_prefix.down,
    name: '20261001_143037_add_media_storage_prefix',
  },
  {
    up: migration_20261012_110154_remove_author_required_flag_for_comment.up,
    down: migration_20261012_110154_remove_author_required_flag_for_comment.down,
    name: '20261012_110154_remove_author_required_flag_for_comment',
  },
  {
    up: migration_20261028_134213_section_heading_group.up,
    down: migration_20261028_134213_section_heading_group.down,
    name: '20261028_134213_section_heading_group',
  },
  {
    up: migration_20261028_134825_dedicated_page_hero.up,
    down: migration_20261028_134825_dedicated_page_hero.down,
    name: '20261028_134825_dedicated_page_hero',
  },
  {
    up: migration_20261106_113418_add_seo_keyphrases.up,
    down: migration_20261106_113418_add_seo_keyphrases.down,
    name: '20261106_113418_add_seo_keyphrases',
  },
  {
    up: migration_20261112_171504_add_autosave_to_live_preview_collections.up,
    down: migration_20261112_171504_add_autosave_to_live_preview_collections.down,
    name: '20261112_171504_add_autosave_to_live_preview_collections',
  },
  {
    up: migration_20261117_123529_add_autosave_to_header_footer.up,
    down: migration_20261117_123529_add_autosave_to_header_footer.down,
    name: '20261117_123529_add_autosave_to_header_footer',
  },
  {
    up: migration_20261120_165555_redesign_content_layout_footer_socials.up,
    down: migration_20261120_165555_redesign_content_layout_footer_socials.down,
    name: '20261120_165555_redesign_content_layout_footer_socials',
  },
  {
    up: migration_20261123_105827_add_audit_log.up,
    down: migration_20261123_105827_add_audit_log.down,
    name: '20261123_105827_add_audit_log',
  },
  {
    up: migration_20261125_170000_add_cadence_card_icons.up,
    down: migration_20261125_170000_add_cadence_card_icons.down,
    name: '20261125_170000_add_cadence_card_icons',
  },
  {
    up: migration_20261125_180000_add_editor_role.up,
    down: migration_20261125_180000_add_editor_role.down,
    name: '20261125_180000_add_editor_role',
  },
  {
    up: migration_20261125_180100_editor_friendly_choices.up,
    down: migration_20261125_180100_editor_friendly_choices.down,
    name: '20261125_180100_editor_friendly_choices',
  },
  {
    up: migration_20261125_180200_standard_link_field.up,
    down: migration_20261125_180200_standard_link_field.down,
    name: '20261125_180200_standard_link_field',
  },
  {
    up: migration_20261125_180300_post_sections.up,
    down: migration_20261125_180300_post_sections.down,
    name: '20261125_180300_post_sections',
  },
  {
    up: migration_20261203_093230_guard_policy.up,
    down: migration_20261203_093230_guard_policy.down,
    name: '20261203_093230_guard_policy',
  },
  {
    up: migration_20261205_133720_translator_runs.up,
    down: migration_20261205_133720_translator_runs.down,
    name: '20261205_133720_translator_runs',
  },
  {
    up: migration_20261206_120000_translator_row_links.up,
    down: migration_20261206_120000_translator_row_links.down,
    name: '20261206_120000_translator_row_links',
  },
  {
    up: migration_20261207_120000_users_sso_subject.up,
    down: migration_20261207_120000_users_sso_subject.down,
    name: '20261207_120000_users_sso_subject',
  },
  {
    up: migration_20261209_094307_northline_card_icons.up,
    down: migration_20261209_094307_northline_card_icons.down,
    name: '20261209_094307_northline_card_icons',
  },
  {
    up: migration_20261209_124439_mcp_plugin_skills.up,
    down: migration_20261209_124439_mcp_plugin_skills.down,
    name: '20261209_124439_mcp_plugin_skills',
  },
  {
    up: migration_20261210_092205_add_workflows.up,
    down: migration_20261210_092205_add_workflows.down,
    name: '20261210_092205_add_workflows',
  },
  {
    up: migration_20261223_143341_drop_translator_mcp_tools.up,
    down: migration_20261223_143341_drop_translator_mcp_tools.down,
    name: '20261223_143341_drop_translator_mcp_tools',
  },
  {
    up: migration_20261223_155735_page_templates.up,
    down: migration_20261223_155735_page_templates.down,
    name: '20261223_155735_page_templates',
  },
  {
    up: migration_20261228_124902_payload_3_97.up,
    down: migration_20261228_124902_payload_3_97.down,
    name: '20261228_124902_payload_3_97'
  },
];
