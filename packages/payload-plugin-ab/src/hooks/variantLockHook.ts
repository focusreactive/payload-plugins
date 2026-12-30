import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, FieldHook, TypedLocale } from "payload";

import { AB_INHERITED_CONTEXT_KEY, AB_VARIANT_OF_FIELD, DEFAULT_SLUG_FIELD } from "../constants";
import { fieldAt, newIdPerOriginalRow, shapeValue } from "../inheritance/fieldValue";
import type { CollectionABConfig } from "../types/config";
import { getNestedValue } from "../utils/getNestedValue";
import { isVariant } from "../utils/isVariant";
import { resolveId } from "../utils/resolveId";
import { tenantOf } from "../utils/tenantOf";
import { isSlugOfOriginal, variantSlugOf } from "../utils/variantSlug";

export interface InheritedData {
  variantId: number | string;
  locale?: string;
  data: Record<string, unknown>;
}

interface LockedCollection {
  collection: CollectionSlug;
  abConfig: CollectionABConfig;
}

type Args = HookArgs<FieldHook>;

const isEmpty = (value: unknown) => value === undefined || value === null || value === "";

const originalInLocaleOf = async (
  { data = {}, originalDoc = {}, req, system }: Args,
  { collection, abConfig }: LockedCollection
) => {
  const id = resolveId(data[AB_VARIANT_OF_FIELD]);
  const original =
    id !== null &&
    ((await system("take a value a variant does not have yet from its original").findByIDOrNull({
      collection,
      id,
      depth: 0,
      fallbackLocale: false,
      showHiddenFields: true,
      ...(req.locale ? { locale: req.locale as TypedLocale } : {}),
    })) as Record<string, unknown> | null);
  return original &&
    tenantOf(abConfig, original) === tenantOf(abConfig, { ...originalDoc, ...data })
    ? original
    : null;
};

export const buildInheritedLockHook =
  (locked: LockedCollection, path: string) =>
  async (args: Args): Promise<unknown> => {
    const { value, previousValue, data = {}, originalDoc = {}, operation, req } = args;
    if (operation !== "update" || !isVariant(originalDoc) || !isVariant(data)) return value;
    const inherited = req.context[AB_INHERITED_CONTEXT_KEY] as InheritedData | undefined;
    const valueFromOriginal =
      inherited &&
      inherited.variantId === originalDoc.id &&
      (inherited.locale === undefined || inherited.locale === req.locale)
        ? getNestedValue(inherited.data, path)
        : undefined;
    if (valueFromOriginal !== undefined) return valueFromOriginal;
    if (!isEmpty(previousValue) || req.locale === "all") return previousValue ?? null;
    // Without it a required field that is new in this locale could never be saved: the user may not fill it in.
    const original = await originalInLocaleOf(args, locked);
    const { payload } = req;
    const fields = payload.collections[locked.collection]?.config.flattenedFields ?? [];
    return original
      ? shapeValue(
          fieldAt(fields, path),
          getNestedValue(original, path),
          { payload, rowId: newIdPerOriginalRow() },
          true
        )
      : null;
  };

export const buildSlugLockHook =
  (locked: LockedCollection) =>
  async (args: Args): Promise<unknown> => {
    const { value, previousValue, data = {}, originalDoc = {}, operation, req } = args;
    if (!isVariant(data)) return value;
    const own = operation === "update" && isVariant(originalDoc) ? previousValue : value;
    if (req.locale === "all") return own ?? null;
    const slugField = locked.abConfig.slugField ?? DEFAULT_SLUG_FIELD;
    const originalSlug = (await originalInLocaleOf(args, locked))?.[slugField];
    return !isEmpty(originalSlug) && (isEmpty(own) || isSlugOfOriginal(own, originalSlug))
      ? variantSlugOf(originalSlug, originalDoc.id as number | string | undefined)
      : (own ?? null);
  };
