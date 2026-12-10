import { storedKeyOf } from "../../../core/domain/document-address/index.js";

import type { ManagedDocument } from "./ManagedDocuments.types.js";

export function schemaKeyOf({ kind, slug }: Pick<ManagedDocument, "kind" | "slug">): string {
  if (kind === "global") return storedKeyOf({ kind, global: slug }).slug;
  return slug;
}
