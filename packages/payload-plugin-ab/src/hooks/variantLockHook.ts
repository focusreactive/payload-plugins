import type { FieldHook } from "payload";

import { AB_INHERITED_CONTEXT_KEY } from "../constants";
import { getNestedValue } from "../utils/getNestedValue";
import { isVariant } from "../utils/isVariant";

export const buildVariantLockHook =
  (path: string): FieldHook =>
  ({ value, previousValue, data = {}, originalDoc = {}, operation, req }) => {
    if (operation !== "update" || !isVariant(originalDoc) || !isVariant(data)) return value;
    const inherited = (req.context[AB_INHERITED_CONTEXT_KEY] ?? {}) as Record<string, unknown>;
    const valueFromOriginal = getNestedValue(inherited, path);
    return valueFromOriginal === undefined ? (previousValue ?? null) : valueFromOriginal;
  };
