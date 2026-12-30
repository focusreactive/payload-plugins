import type { HookTools } from "@focus-reactive/payload-plugin-guard";
import { APIError, type Payload, type TypedLocale, type Where } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_INHERITED_CONTEXT_KEY, AB_VARIANT_OF_FIELD } from "../constants";
import { cascadeContext, type ExperimentContext } from "../experiment/context";
import type { InheritedData } from "../hooks/variantLockHook";
import { getNestedValue } from "../utils/getNestedValue";
import { runEach } from "../utils/runEach";
import { tenantOf } from "../utils/tenantOf";
import { fieldAt, isSameValue, newIdPerOriginalRow, shapeValue, storedPathsOf } from "./fieldValue";
import { isTranslatedTo } from "./translatedLocales";

type Doc = Record<string, unknown>;
type Id = number | string;

type InheritanceContext = ExperimentContext & { caller: HookTools["caller"] };

const nested = (values: readonly (readonly [path: string, value: unknown])[]): Doc => {
  const doc: Doc = {};
  for (const [path, value] of values) {
    const names = path.split(".");
    const last = names.pop() as string;
    let parent = doc;
    for (const name of names) parent = (parent[name] ??= {}) as Doc;
    parent[last] = value;
  }
  return doc;
};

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
  const listed = Object.keys(ctx.abConfig.inheritedFields ?? {});
  if (listed.length === 0) return;

  const { req, collection } = ctx;
  const { payload } = req;
  const config = payload.collections[collection]?.config;
  if (!config) return;
  const paths = listed.flatMap((path) => storedPathsOf(config.flattenedFields, path));
  const hasDrafts = hasDraftsEnabled(config);
  const system = ctx.system("keep the inherited fields of variants equal to the original's");

  const read = async (where: Where, version: "latest" | "published") => {
    const isPublishedOnly = hasDrafts && version === "published";
    const { docs } = await system.find({
      collection,
      where: isPublishedOnly ? { and: [where, { _status: { equals: "published" } }] } : where,
      draft: hasDrafts && version === "latest",
      depth: 0,
      pagination: false,
      showHiddenFields: true,
      ...(payload.config.localization ? { locale: "all" as TypedLocale } : {}),
    });
    return docs as unknown as Doc[];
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

  const updateLatest = async (variant: Doc) => {
    const id = variant.id as Id;
    const isDraft = isOriginalUnpublished || variant._status === "draft";
    const allLocales = localesDefaultFirst(payload);
    const translated = allLocales.filter(
      (locale) =>
        !locale ||
        isDraft ||
        isTranslatedTo(locale, config.flattenedFields, variant, { payload, ignored: paths })
    );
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
      const data = nested(
        changed.map(({ path, field }) => [
          path,
          shapeValue(field, getNestedValue(source, path), { payload, rowId }, true),
        ])
      );
      await system.update({
        collection,
        id,
        data,
        depth: 0,
        context: {
          ...cascadeContext(ctx, [parentId, id]),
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
    const rowId = newIdPerOriginalRow();
    await system.updatePublishedWithoutDraft({
      collection,
      id: published.id as Id,
      data: Object.fromEntries(
        changed.map(({ path, field }) => [
          path,
          shapeValue(field, getNestedValue(original, path), { payload, rowId }),
        ])
      ) as never,
    });
  };

  await runEach(
    req,
    (await variantsOf("latest")).map((variant) => async () => {
      try {
        await updateLatest(variant);
      } catch (error) {
        throw await refusalOf(error, ctx, variant.id as Id);
      }
    })
  );
  // A variant with an unpublished draft, which may even have left the test, still serves its published version.
  const published = hasDrafts && !isOriginalUnpublished ? await variantsOf("published") : [];
  for (const variant of published) {
    await updatePublished(variant);
  }
};
