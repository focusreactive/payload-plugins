import { ID_AS_TITLE } from "../../../types/wire/ViewDocuments.js";

export function titleOf(doc: Record<string, unknown>, field: string | undefined): string | null {
  const value = field && field !== ID_AS_TITLE ? doc[field] : undefined;
  return typeof value === "string" && value.length > 0 ? value : null;
}
