import type { HookTools } from "@focus-reactive/payload-plugin-guard";
import { APIError, type Payload, type TypedLocale, type Where } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_INHERITED_CONTEXT_KEY, AB_VARIANT_OF_FIELD } from "../constants";
import { type ExperimentContext, inheritedWriteContext } from "../experiment/context";
import type { InheritedData } from "../hooks/variantLockHook";
import { getNestedValue } from "../utils/getNestedValue";
import { isInTransaction, runEach } from "../utils/runEach";
import { setNestedValue } from "../utils/setNestedValue";
import { tenantOf } from "../utils/tenantOf";
import {
  fieldAt,
  inheritedPathsOf,
  isLocalized,
  isSameValue,
  newIdPerOriginalRow,
  shapeValue,
  withInherited,
} from "./fieldValue";
import { isTranslatedOutsideRows, isTranslatedTo } from "./translatedLocales";

type Doc = Record<string, unknown>;
type Id = number | string;

type InheritanceContext = ExperimentContext & { caller: HookTools["caller"] };

const omit = (byLocale: Doc, locales: readonly string[]) =>
  Object.fromEntries(Object.entries(byLocale).filter(([locale]) => !locales.includes(locale)));

const localesDefaultFirst = (payload: Payload) => {
  const { localization } = payload.config;
  if (!localization) return [undefined];
  const { defaultLocale, localeCodes } = localization;
  return [defaultLocale, ...localeCodes.filter((locale) => locale !== defaultLocale)];
};

const refusalOf = async (
  error: unknown,
  { req, caller, collection }: InheritanceContext,
  id: Id
): Promise<unknown> => {
  if (!(error instanceof APIError)) return error;
  const details = `The variant ${String(id)} cannot take the values of its original page. ${error.message}`;
  req.payload.logger.error(`[ab] ${collection}: ${details}`);
  const message = (await caller.can("read", { collection, id }))
    ? details
    : "A variant of this page that you cannot open cannot take its values. Ask someone who can edit that variant.";
  return new APIError(message, error.status, null, true);
};

export const syncInheritedFields = async (
  ctx: InheritanceContext,
  parentId: Id,
  variantId?: Id
): Promise<void> => {
  const { req, collection } = ctx;
  const { payload } = req;
  const config = payload.collections[collection]?.config;
  const paths = config ? inheritedPathsOf(ctx.abConfig, config.flattenedFields) : [];
  if (!config || paths.length === 0) return;
  const hasDrafts = hasDraftsEnabled(config);
  const system = ctx.system("keep the inherited fields of variants equal to the original's");

  const read = async (where: Where, version: "latest" | "published") => {
    const isPublishedOnly = hasDrafts && version === "published";
    return (await system.findStored({
      collection,
      where: isPublishedOnly ? { and: [where, { _status: { equals: "published" } }] } : where,
      draft: version === "latest",
    })) as Doc[];
  };

  const ofParent: Where = { [AB_VARIANT_OF_FIELD]: { equals: parentId } };
  const wanted = variantId ? { and: [ofParent, { id: { equals: variantId } }] } : ofParent;
  const isParent: Where = { id: { equals: parentId } };
  const [original] = [
    ...(await read(isParent, "published")),
    ...(hasDrafts ? await read(isParent, "latest") : []),
  ];
  if (!original) return;
  const isOriginalUnpublished = original._status === "draft";

  const variantsOf = async (version: "latest" | "published") =>
    (await read(wanted, version)).filter(
      (variant) => tenantOf(ctx.abConfig, variant) === tenantOf(ctx.abConfig, original)
    );

  const inherited = paths.map((path) => ({ path, field: fieldAt(config.flattenedFields, path) }));
  const differing = (variant: Doc, locale?: string) =>
    inherited.filter(
      ({ path, field }) =>
        !isSameValue(field, getNestedValue(original, path), getNestedValue(variant, path), {
          payload,
          locale,
        })
    );
  // Read in one locale, because values nested in rich text are by locale only where Payload itself takes them apart.
  const originalIn = async (locale?: string) =>
    (await system.findByIDOrNull({
      collection,
      id: parentId,
      depth: 0,
      showHiddenFields: true,
      ...(locale ? { locale: locale as TypedLocale, fallbackLocale: false } : {}),
    })) as Doc | null;

  const updateLatest = async ({ id }: { id: Id }) => {
    const [variant] = await read({ id: { equals: id } }, "latest");
    if (!variant) return;
    const isDraft = isOriginalUnpublished || variant._status === "draft";
    const allLocales = localesDefaultFirst(payload);
    const complete = withInherited(variant, original, ctx.abConfig, config.flattenedFields);
    const translated: (string | undefined)[] = [];
    for (const locale of allLocales) {
      if (
        !locale ||
        isDraft ||
        (await isTranslatedTo(locale, config.flattenedFields, complete, req))
      ) {
        translated.push(locale);
      }
    }
    const locales = translated.length > 0 ? translated : allLocales.slice(0, 1);
    const rowId = newIdPerOriginalRow();
    // The first write replaces the rows of arrays and blocks, which drops their values in the other locales.
    let changed = inherited.filter((field) =>
      locales.some((locale) => differing(variant, locale).includes(field))
    );
    if (changed.length === 0) return;
    for (const [index, locale] of locales.entries()) {
      if (index > 0) {
        const [current] = await read({ id: { equals: id } }, "latest");
        changed = current ? differing(current, locale) : [];
      }
      const source = changed.length > 0 && (await originalIn(locale));
      if (!source) continue;
      const data = changed.reduce<Doc>(
        (doc, { path, field }) =>
          setNestedValue(
            doc,
            path,
            shapeValue(field, getNestedValue(source, path), { payload, rowId }, true)
          ),
        {}
      );
      await system.update({
        collection,
        id,
        data,
        depth: 0,
        context: {
          ...inheritedWriteContext(ctx, { parentId, variantId: id }),
          [AB_INHERITED_CONTEXT_KEY]: { variantId: id, locale, data } satisfies InheritedData,
        },
        ...(locale ? { locale: locale as TypedLocale } : {}),
        ...(isDraft ? { draft: true } : {}),
      });
    }
  };

  const updatePublished = async (published: Doc) => {
    const changed = differing(published);
    if (changed.length === 0) return;
    const shape = { payload, rowId: newIdPerOriginalRow() };
    const withoutLocale: string[] = [];
    // Without drafts a database refuses a locale in which a required field is empty.
    for (const locale of hasDrafts ? [] : localesDefaultFirst(payload)) {
      const isStorable =
        !locale || (await isTranslatedOutsideRows(locale, config.flattenedFields, published, req));
      if (!isStorable) withoutLocale.push(locale);
    }
    const entries = changed.map(({ path, field }) => {
      const value = shapeValue(field, getNestedValue(original, path), shape);
      return [path, isLocalized(field, payload) ? omit(value as Doc, withoutLocale) : value];
    });
    await system.updatePublishedWithoutDraft({
      collection,
      id: published.id as Id,
      data: Object.fromEntries(entries) as never,
    });
  };

  const isAtomic = await isInTransaction(req);
  await runEach(
    req,
    (await variantsOf("latest"))
      .filter((variant) => differing(variant).length > 0)
      .map((variant) => async () => {
        const id = variant.id as Id;
        try {
          // Someone can be saving the variant right now, and their changes must not be written over with older values.
          if (isAtomic) await system.lockDocument({ collection, id });
          await updateLatest({ id });
        } catch (error) {
          throw await refusalOf(error, ctx, id);
        }
      })
  );
  // What visitors see also has to be right where the writes above do not reach: in the published version behind an unpublished draft, which may even have left the test, and in a locale the variant is not translated to.
  const published = isOriginalUnpublished ? [] : await variantsOf("published");
  for (const variant of published) {
    await updatePublished(variant);
  }
};
