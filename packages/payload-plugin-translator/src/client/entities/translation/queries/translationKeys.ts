type CollectionSlug = string;
type DocumentId = string;

/** The ids of one list page, joined in page order; a different page is a different list. */
type IdsKey = string;

export type TranslationKey = readonly unknown[];

const all = ["translation"] as const;

/** Every key is a child of `all`, so refreshing `all` refreshes every translation read. */
export const translationKeys = {
  all,
  document: (collection: CollectionSlug, id: DocumentId) =>
    [...all, "document", collection, id] as const,
  list: (collection: CollectionSlug, idsKey: IdsKey) =>
    [...all, "list", collection, idsKey] as const,
  collection: (collection: CollectionSlug) => [...all, "collection", collection] as const,
};

/**
 * Payload's ids for a list query; outside `all`, so a translation refresh does not read them again.
 */
export const viewIdsKey = (collection: CollectionSlug, locale: string, whereKey: string) =>
  ["payload", "view-ids", collection, locale, whereKey] as const;
