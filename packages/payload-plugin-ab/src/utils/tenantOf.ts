import type { CollectionABConfig } from "../types/config";
import { getNestedValue } from "./getNestedValue";
import { resolveId } from "./resolveId";

export const tenantOf = (
  { tenantField }: Pick<CollectionABConfig, "tenantField">,
  doc: Record<string, unknown>
) => (tenantField ? resolveId(getNestedValue(doc, tenantField)) : null);
