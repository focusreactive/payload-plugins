import type { CollectionABConfig } from "../types/config";
import { getNestedValue } from "./getNestedValue";
import { resolveId } from "./resolveId";

/** As text, because a request can name the same tenant by a number or a string. */
export const tenantOf = (
  { tenantField }: Pick<CollectionABConfig, "tenantField">,
  doc: Record<string, unknown>
) => {
  const id = tenantField ? resolveId(getNestedValue(doc, tenantField)) : null;
  return id === null ? null : String(id);
};
