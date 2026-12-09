import {
  type BlockLike,
  projectFieldsToFieldLike,
} from "../../../core/kernel/field-traversal/index.js";

/**
 * Both sources of block definitions, projected by value and keyed by slug.
 *
 * Projected here rather than read later because `sanitizeFields` deletes `localized` in place on
 * fields under a localized ancestor, and a rich-text field that embeds blocks is localized — by the
 * time a walk runs, the originals no longer say what is translatable.
 *
 * A slug in both sources resolves to the option's definition: passing one is the more deliberate
 * statement than having it in the config-wide list.
 */
export function embedDefinitions(
  configBlocks: readonly BlockLike[] | undefined,
  embeds: readonly BlockLike[] | undefined
): BlockLike[] {
  // Deduplicated before anything is projected, and projected against itself: a block that reaches
  // another by slug must resolve it against the same table a top-level lookup would, or one slug
  // ends up meaning two things and a block reached only through a reference is dropped in silence.
  const merged = [
    ...new Map(
      [...(configBlocks ?? []), ...(embeds ?? [])].map((block) => [block.slug, block])
    ).values(),
  ];

  return merged.map((block) => ({
    slug: block.slug,
    fields: projectFieldsToFieldLike(block.fields, merged),
  }));
}
