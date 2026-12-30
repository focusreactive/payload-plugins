import type { FieldHook } from "payload";

import { AB_INHERITED_CONTEXT_KEY } from "../constants";
import { getNestedValue } from "../utils/getNestedValue";
import { isVariant } from "../utils/isVariant";

export interface InheritedData {
  variantId: number | string;
  locale?: string;
  data: Record<string, unknown>;
}

export const buildVariantLockHook =
  (path: string): FieldHook =>
  ({ value, previousValue, data = {}, originalDoc = {}, operation, req }) => {
    if (operation !== "update" || !isVariant(originalDoc) || !isVariant(data)) return value;
    const inherited = req.context[AB_INHERITED_CONTEXT_KEY] as InheritedData | undefined;
    const valueFromOriginal =
      inherited &&
      inherited.variantId === originalDoc.id &&
      (inherited.locale === undefined || inherited.locale === req.locale)
        ? getNestedValue(inherited.data, path)
        : undefined;
    return valueFromOriginal === undefined ? (previousValue ?? null) : valueFromOriginal;
  };
