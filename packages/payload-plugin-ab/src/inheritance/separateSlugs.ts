import type { TypedLocale } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_INHERITED_CONTEXT_KEY, DEFAULT_SLUG_FIELD } from "../constants";
import { cascadeContext, type ExperimentContext } from "../experiment/context";
import type { InheritedData } from "../hooks/variantLockHook";
import type { DocumentId } from "../utils/requestNotes";
import { variantSlugOf } from "../utils/variantSlug";

/** A copy of a page keeps the page's slug in every locale but the one it was made in, and would serve the original there. */
export const separateSlugs = async (
  ctx: ExperimentContext,
  parentId: DocumentId,
  id: DocumentId
): Promise<void> => {
  const { req, collection } = ctx;
  const slugField = ctx.abConfig.slugField ?? DEFAULT_SLUG_FIELD;
  const config = req.payload.collections[collection]?.config;
  const field = config?.flattenedFields.find(({ name }) => name === slugField);
  if (!(config && req.payload.config.localization && field?.localized)) return;

  const system = ctx.system("give a variant a slug of its own in every locale");
  const read = async (documentId: DocumentId) =>
    (await system.findByIDOrNull({
      collection,
      id: documentId,
      depth: 0,
      draft: hasDraftsEnabled(config),
      locale: "all" as TypedLocale,
    })) as Record<string, unknown> | null;
  const [original, variant] = [await read(parentId), await read(id)];
  const originalSlugs = (original?.[slugField] ?? {}) as Record<string, unknown>;
  const slugs = (variant?.[slugField] ?? {}) as Record<string, unknown>;

  for (const [locale, slug] of Object.entries(originalSlugs)) {
    // Payload names a copy "<slug> - Copy" when the field is unique or required.
    if (!slug || !(slugs[locale] === slug || slugs[locale] === `${String(slug)} - Copy`)) continue;
    const data = { [slugField]: variantSlugOf(slug) };
    await system.update({
      collection,
      id,
      data,
      depth: 0,
      locale: locale as TypedLocale,
      context: {
        ...cascadeContext(ctx, [parentId, id]),
        [AB_INHERITED_CONTEXT_KEY]: { variantId: id, locale, data } satisfies InheritedData,
      },
      ...(variant?._status === "draft" ? { draft: true } : {}),
    });
  }
};
