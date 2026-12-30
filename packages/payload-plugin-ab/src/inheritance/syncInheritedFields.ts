import type { HookTools } from "@focus-reactive/payload-plugin-guard";
import {
  APIError,
  type FlattenedField,
  type Payload,
  type TypedLocale,
  ValidationError,
  type Where,
} from "payload";
import { hasDraftsEnabled } from "payload/shared";

import { AB_INHERITED_CONTEXT_KEY, AB_VARIANT_OF_FIELD } from "../constants";
import { type ExperimentContext, inCascade } from "../experiment/context";
import type { InheritedData } from "../hooks/variantLockHook";
import { getNestedValue } from "../utils/getNestedValue";
import { isSameValue, newIdPerOriginalRow, shapeValue } from "./fieldValue";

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

const setAt = (doc: Doc, path: string, value: unknown) => {
  const [name = path, ...rest] = path.split(".");
  if (rest.length === 0) {
    doc[name] = value;
    return;
  }
  doc[name] = { ...(doc[name] as Doc | undefined) };
  setAt(doc[name] as Doc, rest.join("."), value);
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
  if (!(error instanceof ValidationError)) return error;
  const details = `The variant ${String(id)} cannot take the values of its original page. ${error.message}`;
  req.payload.logger.error(`[ab] ${collection}: ${details}`);
  const message = (await caller.can("read", { collection, id }))
    ? details
    : "A variant of this page that you cannot open cannot take its values. Ask someone who can edit that variant.";
  return new APIError(message, 400, null, true);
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
  const requestLocale = { locale: req.locale, fallbackLocale: req.fallbackLocale };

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

  try {
    const ofParent: Where = { [AB_VARIANT_OF_FIELD]: { equals: parentId } };
    const wanted = variantId ? { and: [ofParent, { id: { equals: variantId } }] } : ofParent;
    const variants = await read(wanted, "latest");
    if (variants.length === 0) return;

    const isParent: Where = { id: { equals: parentId } };
    const [original] = [
      ...(await read(isParent, "published")),
      ...(hasDrafts ? await read(isParent, "latest") : []),
    ];
    if (!original) return;
    const isOriginalUnpublished = original._status === "draft";

    const inherited = paths.map((path) => ({ path, field: fieldAt(config.flattenedFields, path) }));
    const differing = (variant: Doc, locale?: string) =>
      inherited.filter(
        ({ path, field }) =>
          !isSameValue(field, getNestedValue(original, path), getNestedValue(variant, path), {
            payload,
            locale,
          })
      );
    const withOriginalValues = (
      base: Doc,
      fields: readonly InheritedField[],
      rowId: ReturnType<typeof newIdPerOriginalRow>,
      locale?: string
    ) => {
      const data = { ...base };
      for (const { path, field } of fields) {
        const value = shapeValue(field, getNestedValue(original, path), { payload, locale, rowId });
        setAt(data, path, value);
      }
      return data;
    };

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
        const data = withOriginalValues({}, changed, rowId, locale);
        req.context[AB_INHERITED_CONTEXT_KEY] = { variantId: id, data } satisfies InheritedData;
        await system.update({
          collection,
          id,
          data,
          depth: 0,
          ...(locale ? { locale: locale as TypedLocale } : {}),
          ...(isOriginalUnpublished || variant._status === "draft" ? { draft: true } : {}),
        });
      }
    };

    const updatePublished = async (published: Doc) => {
      const changed = differing(published);
      if (changed.length === 0) return;
      const stored = Object.fromEntries(
        changed.map(({ path }) => {
          const [name = path] = path.split(".");
          return [name, published[name]];
        })
      );
      await system.updatePublishedWithoutDraft({
        collection,
        id: published.id as Id,
        data: withOriginalValues(stored, changed, newIdPerOriginalRow()) as never,
      });
    };

    const withUnpublishedEdits = new Set(
      variants.filter(({ _status }) => _status === "draft").map(({ id }) => id)
    );
    const published =
      withUnpublishedEdits.size > 0 && !isOriginalUnpublished
        ? await read(wanted, "published")
        : [];
    await inCascade(req, async () => {
      for (const variant of variants) {
        await updateLatest(variant).catch(async (error: unknown) => {
          throw await refusalOf(error, ctx, variant.id as Id);
        });
      }
      for (const variant of published.filter(({ id }) => withUnpublishedEdits.has(id))) {
        await updatePublished(variant);
      }
    });
  } finally {
    Object.assign(req, requestLocale);
    req.context[AB_INHERITED_CONTEXT_KEY] = undefined;
  }
};
