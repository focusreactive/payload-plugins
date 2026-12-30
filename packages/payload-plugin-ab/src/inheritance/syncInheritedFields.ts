import type { HookTools } from "@focus-reactive/payload-plugin-guard";
import { APIError, type FlattenedField, type Payload, type TypedLocale, type Where } from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_INHERITED_CONTEXT_KEY, AB_VARIANT_OF_FIELD } from "../constants";
import { cascadeContext, type ExperimentContext } from "../experiment/context";
import type { InheritedData } from "../hooks/variantLockHook";
import { getNestedValue } from "../utils/getNestedValue";
import { resolveId } from "../utils/resolveId";
import { runEach } from "../utils/runEach";
import { isSameValue, newIdPerOriginalRow, shapeValue } from "./fieldValue";
import { copyToVariant } from "./saveOrder";

type Doc = Record<string, unknown>;
type Id = number | string;

type InheritanceContext = ExperimentContext & { caller: HookTools["caller"] };

interface InheritedField {
  path: string;
  field: FlattenedField;
}

const fieldAt = (fields: readonly FlattenedField[], path: string): FlattenedField => {
  const [name, ...rest] = path.split(".");
  const field = fields.find((candidate) => candidate.name === name) as FlattenedField;
  return rest.length > 0 && "flattenedFields" in field
    ? fieldAt(field.flattenedFields, rest.join("."))
    : field;
};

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
  const paths = Object.keys(ctx.abConfig.inheritedFields ?? {});
  if (paths.length === 0) return;

  const { req, collection } = ctx;
  const { payload } = req;
  const config = payload.collections[collection]?.config;
  if (!config) return;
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

  const { tenantField } = ctx.abConfig;
  const tenantOf = (doc: Doc) => (tenantField ? resolveId(getNestedValue(doc, tenantField)) : null);
  const variantsOf = async (version: "latest" | "published") =>
    (await read(wanted, version)).filter((variant) => tenantOf(variant) === tenantOf(original));

  const inherited = paths.map((path) => ({ path, field: fieldAt(config.flattenedFields, path) }));
  const differing = (variant: Doc, locale?: string) =>
    inherited.filter(
      ({ path, field }) =>
        !isSameValue(field, getNestedValue(original, path), getNestedValue(variant, path), {
          payload,
          locale,
        })
    );
  const originalValues = (
    fields: readonly InheritedField[],
    rowId: ReturnType<typeof newIdPerOriginalRow>,
    locale?: string
  ) =>
    fields.map(
      ({ path, field }) =>
        [
          path,
          shapeValue(field, getNestedValue(original, path), { payload, locale, rowId }),
        ] as const
    );

  const updateLatest = async (variant: Doc) => {
    const id = variant.id as Id;
    const rowId = newIdPerOriginalRow();
    // The first write replaces the rows of arrays and blocks, which drops their values in the other locales.
    let changed = differing(variant);
    if (changed.length === 0) return;
    for (const [index, locale] of localesDefaultFirst(payload).entries()) {
      if (index > 0) {
        const [current] = await read({ id: { equals: id } }, "latest");
        changed = current ? differing(current, locale) : [];
      }
      if (changed.length === 0) continue;
      const data = nested(originalValues(changed, rowId, locale));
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
        ...(isOriginalUnpublished || variant._status === "draft" ? { draft: true } : {}),
      });
    }
  };

  const updatePublished = async (published: Doc) => {
    const changed = differing(published);
    if (changed.length === 0) return;
    await system.updatePublishedWithoutDraft({
      collection,
      id: published.id as Id,
      data: Object.fromEntries(originalValues(changed, newIdPerOriginalRow())) as never,
    });
  };

  const copyTo = (variant: Doc, copy: () => Promise<unknown>) =>
    variantId ? copy() : copyToVariant(req, collection, variant.id as Id, copy);

  await runEach(
    req,
    (await variantsOf("latest")).map((variant) => async () => {
      try {
        await copyTo(variant, () => updateLatest(variant));
      } catch (error) {
        throw await refusalOf(error, ctx, variant.id as Id);
      }
    })
  );
  // A variant with an unpublished draft, which may even have left the test, still serves its published version.
  const published = hasDrafts && !isOriginalUnpublished ? await variantsOf("published") : [];
  for (const variant of published) {
    await copyTo(variant, () => updatePublished(variant));
  }
};
