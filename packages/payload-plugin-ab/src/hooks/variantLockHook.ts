import type { HookArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, FieldHook, TypedLocale } from "payload";

import {
  AB_INHERITED_CONTEXT_KEY,
  AB_NEW_SLUG_CONTEXT_KEY,
  AB_VARIANT_OF_FIELD,
  DEFAULT_SLUG_FIELD,
} from "../constants";
import { fieldAt, newIdPerOriginalRow, shapeValue } from "../inheritance/fieldValue";
import { isValueTranslated } from "../inheritance/translatedLocales";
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

/** The slug that "Add variant" has chosen for the copy it is making. */
export interface NewVariantSlug {
  parentId: number | string;
  slug: string;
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
    const isNew = operation === "create";
    if (!isVariant(data) || !(isNew || isVariant(originalDoc))) return value;
    const inherited = req.context[AB_INHERITED_CONTEXT_KEY] as InheritedData | undefined;
    const valueFromOriginal =
      inherited &&
      inherited.variantId === originalDoc.id &&
      (inherited.locale === undefined || inherited.locale === req.locale)
        ? getNestedValue(inherited.data, path)
        : undefined;
    if (valueFromOriginal !== undefined) return valueFromOriginal;
    if (req.locale === "all") return isNew ? value : (previousValue ?? null);
    const { payload } = req;
    const field = fieldAt(
      payload.collections[locked.collection]?.config.flattenedFields ?? [],
      path
    );
    const hasValue = !isNew && !isEmpty(previousValue);
    if (
      hasValue &&
      (await isValueTranslated(field, previousValue, { ...originalDoc, ...data }, req))
    ) {
      return previousValue;
    }
    // Without it a variant could not be saved when a value is required: the user cannot fill it in here.
    const original = await originalInLocaleOf(args, locked);
    return original
      ? shapeValue(
          field,
          getNestedValue(original, path),
          { payload, rowId: newIdPerOriginalRow() },
          true
        )
      : isNew
        ? value
        : (previousValue ?? null);
  };

export const buildSlugLockHook =
  (locked: LockedCollection) =>
  async (args: Args): Promise<unknown> => {
    const { value, previousValue, data = {}, originalDoc = {}, operation, req, siblingData } = args;
    if (!isVariant(data)) return value;
    const created = req.context[AB_NEW_SLUG_CONTEXT_KEY] as NewVariantSlug | undefined;
    const isCreated =
      operation === "create" &&
      created &&
      String(created.parentId) === String(resolveId(data[AB_VARIANT_OF_FIELD]));
    if (isCreated) return created.slug;
    const own = operation === "update" && isVariant(originalDoc) ? previousValue : value;
    const slugField = locked.abConfig.slugField ?? DEFAULT_SLUG_FIELD;
    const keepOwn = () => {
      if (!isEmpty(own)) return own;
      // Not null: a unique index of MongoDB counts it as a value, so a second variant without a slug could not be saved.
      Reflect.deleteProperty(siblingData, slugField);
      return undefined;
    };
    if (req.locale === "all") return keepOwn();
    const originalSlug = (await originalInLocaleOf(args, locked))?.[slugField];
    return !isEmpty(originalSlug) && (isEmpty(own) || isSlugOfOriginal(own, originalSlug, req))
      ? variantSlugOf(originalSlug, originalDoc.id as number | string | undefined)
      : keepOwn();
  };
