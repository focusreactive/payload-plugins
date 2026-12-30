import type { TypedLocale, Where } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_VARIANT_OF_FIELD, DEFAULT_SLUG_FIELD } from "../constants";
import { cascadeContext, type ExperimentContext } from "../experiment/context";
import type { DocumentId } from "../utils/requestNotes";
import { isSlugOfOriginal } from "../utils/variantSlug";
import { withInherited } from "./fieldValue";
import { isTranslatedTo } from "./translatedLocales";

type Doc = Record<string, unknown>;

/** Saves the variants of a page, or one of them, in every locale where they have no slug yet or still that of the original, as a copy does; the slug lock then gives them one of their own. */
export const separateSlugs = async (
  ctx: ExperimentContext,
  parentId: DocumentId,
  variantId?: DocumentId
): Promise<void> => {
  const { req, collection, abConfig } = ctx;
  const { payload } = req;
  const slugField = abConfig.slugField ?? DEFAULT_SLUG_FIELD;
  const config = payload.collections[collection]?.config;
  const field = config?.flattenedFields.find(({ name }) => name === slugField);
  if (!(config && payload.config.localization && field?.localized)) return;

  const system = ctx.system("give a variant a slug of its own in every locale");
  const read = async (where: Where, draft: boolean) => {
    const { docs } = await system.find({
      collection,
      where,
      depth: 0,
      draft,
      locale: "all" as TypedLocale,
      pagination: false,
      showHiddenFields: true,
    });
    return docs as unknown as Doc[];
  };
  const [original] = await read({ id: { equals: parentId } }, false);
  if (!original) return;
  const ofParent: Where = { [AB_VARIANT_OF_FIELD]: { equals: parentId } };
  const variants = await read(
    variantId ? { and: [ofParent, { id: { equals: variantId } }] } : ofParent,
    hasDraftsEnabled(config)
  );

  for (const variant of variants) {
    const id = variant.id as DocumentId;
    const slugs = (variant[slugField] ?? {}) as Doc;
    const isDraft = variant._status === "draft";
    const complete = withInherited(variant, original, abConfig, config.flattenedFields);
    for (const [locale, slug] of Object.entries((original[slugField] ?? {}) as Doc)) {
      const needsSlug = slug && (!slugs[locale] || isSlugOfOriginal(slugs[locale], slug, req));
      const canSave = async () =>
        isDraft || (await isTranslatedTo(locale, config.flattenedFields, complete, req));
      if (!(needsSlug && (await canSave()))) continue;
      await system.update({
        collection,
        id,
        data: {},
        depth: 0,
        locale: locale as TypedLocale,
        context: cascadeContext(ctx, [parentId, id]),
        ...(isDraft ? { draft: true } : {}),
      });
    }
  }
};
