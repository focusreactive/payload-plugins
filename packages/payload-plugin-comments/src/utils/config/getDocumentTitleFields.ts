import type { CollectionEntry } from "../../types";

/**
 * Slug → title field, for `collections` entries that set a `titleField`.
 * Collections without one (or with `"id"`) show the document id as title and
 * are never read by the document-titles endpoint.
 */
export function getDocumentTitleFields(entries: CollectionEntry[] = []): Record<string, string> {
  const result: Record<string, string> = {};

  for (const { slug, titleField } of entries) {
    if (titleField && titleField !== "id") result[slug] = titleField;
  }

  return result;
}
