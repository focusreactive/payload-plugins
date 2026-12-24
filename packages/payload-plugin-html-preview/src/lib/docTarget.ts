import type { DefaultDocumentIDType, SanitizedPermissions } from "payload";

export type DocTarget = { collectionSlug: string; id: DefaultDocumentIDType; field?: string };

export const editableDocTarget = (
  doc: string,
  field: string | undefined,
  permissions: SanitizedPermissions | undefined
): DocTarget | null => {
  const [collectionSlug, id] = doc.split(":");
  if (!permissions?.collections?.[collectionSlug]?.update) {
    return null;
  }
  // Postgres ids are numbers, MongoDB's are strings; the attribute is text either way.
  return {
    collectionSlug,
    id: (/^\d+$/u.test(id) ? Number(id) : id) as DefaultDocumentIDType,
    field,
  };
};
