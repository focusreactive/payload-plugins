import * as migration_20260316_220744_init from './20260316_220744_init';
import * as migration_20260326_120907_content_releases from './20260326_120907_content_releases';
import * as migration_20260420_140729_create_preset_per_block_tables from './20260420_140729_create_preset_per_block_tables';
import * as migration_20260422_214318_add_rollback_skipped_column_to_releases from './20260422_214318_add_rollback_skipped_column_to_releases';
import * as migration_20260508_140239_align_schema_and_localize from './20260508_140239_align_schema_and_localize';
import * as migration_20260512_104342_localize_block_fields from './20260512_104342_localize_block_fields';
import * as migration_20260518_215435_create_comment_reads from './20260518_215435_create_comment_reads';
import * as migration_20260529_121405_create_ab_experiments from './20260529_121405_create_ab_experiments';
import * as migration_20260602_230716_add_hidden_to_sections from './20260602_230716_add_hidden_to_sections';
import * as migration_20260614_230241_add_content_block_hero_media_cta_remove_copy from './20260614_230241_add_content_block_hero_media_cta_remove_copy';
import * as migration_20260707_125950_create_translator_provenance from './20260707_125950_create_translator_provenance';
import * as migration_20261026_214339_create_translator_runs from './20261026_214339_create_translator_runs';
import * as migration_20261210_023039_header_footer_globals from './20261210_023039_header_footer_globals';

export const migrations = [
  {
    up: migration_20260316_220744_init.up,
    down: migration_20260316_220744_init.down,
    name: '20260316_220744_init',
  },
  {
    up: migration_20260326_120907_content_releases.up,
    down: migration_20260326_120907_content_releases.down,
    name: '20260326_120907_content_releases',
  },
  {
    up: migration_20260420_140729_create_preset_per_block_tables.up,
    down: migration_20260420_140729_create_preset_per_block_tables.down,
    name: '20260420_140729_create_preset_per_block_tables',
  },
  {
    up: migration_20260422_214318_add_rollback_skipped_column_to_releases.up,
    down: migration_20260422_214318_add_rollback_skipped_column_to_releases.down,
    name: '20260422_214318_add_rollback_skipped_column_to_releases',
  },
  {
    up: migration_20260508_140239_align_schema_and_localize.up,
    down: migration_20260508_140239_align_schema_and_localize.down,
    name: '20260508_140239_align_schema_and_localize',
  },
  {
    up: migration_20260512_104342_localize_block_fields.up,
    down: migration_20260512_104342_localize_block_fields.down,
    name: '20260512_104342_localize_block_fields',
  },
  {
    up: migration_20260518_215435_create_comment_reads.up,
    down: migration_20260518_215435_create_comment_reads.down,
    name: '20260518_215435_create_comment_reads',
  },
  {
    up: migration_20260529_121405_create_ab_experiments.up,
    down: migration_20260529_121405_create_ab_experiments.down,
    name: '20260529_121405_create_ab_experiments',
  },
  {
    up: migration_20260602_230716_add_hidden_to_sections.up,
    down: migration_20260602_230716_add_hidden_to_sections.down,
    name: '20260602_230716_add_hidden_to_sections',
  },
  {
    up: migration_20260614_230241_add_content_block_hero_media_cta_remove_copy.up,
    down: migration_20260614_230241_add_content_block_hero_media_cta_remove_copy.down,
    name: '20260614_230241_add_content_block_hero_media_cta_remove_copy',
  },
  {
    up: migration_20260707_125950_create_translator_provenance.up,
    down: migration_20260707_125950_create_translator_provenance.down,
    name: '20260707_125950_create_translator_provenance',
  },
  {
    up: migration_20261026_214339_create_translator_runs.up,
    down: migration_20261026_214339_create_translator_runs.down,
    name: '20261026_214339_create_translator_runs',
  },
  {
    up: migration_20261210_023039_header_footer_globals.up,
    down: migration_20261210_023039_header_footer_globals.down,
    name: '20261210_023039_header_footer_globals'
  },
];
