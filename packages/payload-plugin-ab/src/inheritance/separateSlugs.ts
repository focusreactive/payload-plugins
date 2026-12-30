import type { TypedLocale } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_VARIANT_OF_FIELD, DEFAULT_SLUG_FIELD } from "../constants";
import { type ExperimentContext, inheritedWriteContext } from "../experiment/context";
import type { DocumentId } from "../utils/requestNotes";
import { isSlugOfOriginal, variantSlugOf } from "../utils/variantSlug";
import { withInherited } from "./fieldValue";
import { canBeSavedIn, isTranslatedOutsideRows } from "./translatedLocales";

type Doc = Record<string, unknown>;

/** With the experimental `localizeStatus` a document has a status per locale. */
const isDraftSomewhere = ({ _status: status }: Doc) =>
  typeof status === "object" && status !== null
    ? Object.values(status).includes("draft")
    : status === "draft";

/** Gives the variants of a page, or one of them, a slug of their own in every locale where they have none yet or still that of the original, as a copy does. */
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
  const variantsOf = (draft: boolean) =>
    system.findStored({
      collection,
      where: {
        and: [
          { [AB_VARIANT_OF_FIELD]: { equals: parentId } },
          ...(variantId ? [{ id: { equals: variantId } }] : []),
        ],
      },
      draft,
    });
  const [original] = await system.findStored({ collection, where: { id: { equals: parentId } } });
  if (!original) return;
  const missingIn = (variant: Doc) => {
    const slugs = (variant[slugField] ?? {}) as Doc;
    return Object.entries((original[slugField] ?? {}) as Doc).filter(
      ([locale, slug]) => slug && (!slugs[locale] || isSlugOfOriginal(slugs[locale], slug, req))
    );
  };

  const hasDrafts = hasDraftsEnabled(config);
  for (const variant of await variantsOf(true)) {
    const id = variant.id as DocumentId;
    const isDraft = isDraftSomewhere(variant);
    const complete = withInherited(variant, original, abConfig, config.flattenedFields);
    for (const [locale] of missingIn(variant)) {
      if (!(isDraft || (await canBeSavedIn(locale, config.flattenedFields, complete, req)))) {
        continue;
      }
      await system.update({
        collection,
        id,
        data: {},
        depth: 0,
        locale: locale as TypedLocale,
        context: inheritedWriteContext(ctx, { parentId, variantId: id }),
        ...(isDraft ? { draft: true } : {}),
      });
    }
  }
  // Where a save would publish a draft or be refused, only the slug itself is written.
  for (const variant of await variantsOf(false)) {
    const id = variant.id as DocumentId;
    const slugs: Doc = {};
    for (const [locale, slug] of missingIn(variant)) {
      // Without drafts a database refuses a locale in which a required field is empty.
      const isStorable =
        hasDrafts || (await isTranslatedOutsideRows(locale, config.flattenedFields, variant, req));
      if (isStorable) slugs[locale] = variantSlugOf(slug, id);
    }
    if (Object.keys(slugs).length === 0) continue;
    const data = { [slugField]: { ...(variant[slugField] as Doc | null), ...slugs } };
    await system.updatePublishedWithoutDraft({ collection, id, data });
  }
};
