import type { TypedLocale } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { DEFAULT_SLUG_FIELD } from "../constants";
import { cascadeContext, type ExperimentContext } from "../experiment/context";
import type { DocumentId } from "../utils/requestNotes";
import { isSlugOfOriginal } from "../utils/variantSlug";
import { isTranslatedTo } from "./translatedLocales";

type SlugByLocale = Record<string, unknown>;

/** Saves a variant in every locale where it still has the slug of its original, as a copy does; the slug lock then gives it one of its own. */
export const separateSlugs = async (
  ctx: ExperimentContext,
  parentId: DocumentId,
  id: DocumentId
): Promise<void> => {
  const { req, collection } = ctx;
  const { payload } = req;
  const slugField = ctx.abConfig.slugField ?? DEFAULT_SLUG_FIELD;
  const config = payload.collections[collection]?.config;
  const field = config?.flattenedFields.find(({ name }) => name === slugField);
  if (!(config && payload.config.localization && field?.localized)) return;

  const system = ctx.system("give a variant a slug of its own in every locale");
  const read = async (documentId: DocumentId, draft: boolean) =>
    (await system.findByIDOrNull({
      collection,
      id: documentId,
      depth: 0,
      draft,
      locale: "all" as TypedLocale,
      showHiddenFields: true,
    })) as Record<string, unknown> | null;
  const original = await read(parentId, false);
  const variant = await read(id, hasDraftsEnabled(config));
  if (!(original && variant)) return;
  const originalSlugs = (original[slugField] ?? {}) as SlugByLocale;
  const slugs = (variant[slugField] ?? {}) as SlugByLocale;
  const isDraft = variant._status === "draft";

  for (const [locale, slug] of Object.entries(originalSlugs)) {
    const needsSlug = slug && (!slugs[locale] || isSlugOfOriginal(slugs[locale], slug));
    const canSave = () =>
      isDraft ||
      isTranslatedTo(locale, config.flattenedFields, variant, { payload, ignored: [slugField] });
    if (!(needsSlug && canSave())) continue;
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
};
