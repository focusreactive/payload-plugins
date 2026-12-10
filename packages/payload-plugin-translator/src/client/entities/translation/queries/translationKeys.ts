type CollectionSlug = string;
type DocumentId = string;

/** The ids of one list page, joined in page order; a different page is a different list. */
type IdsKey = string;

export type TranslationKey = readonly unknown[];

const all = ["translation"] as const;

/** Every key is a child of `all`, so refreshing `all` refreshes every translation read. */
export const translationKeys = {
  all,
  documents: [...all, "document"] as const,
  document: (collection: CollectionSlug, id: DocumentId) =>
    [...all, "document", collection, id] as const,
  globalDocument: (global: string) => [...all, "global", global] as const,
  list: (collection: CollectionSlug, idsKey: IdsKey) =>
    [...all, "list", collection, idsKey] as const,
  listCounted: (collection: CollectionSlug, idsKey: IdsKey) =>
    [...all, "list", collection, idsKey, "unmatched"] as const,
  collection: (collection: CollectionSlug) => [...all, "collection", collection] as const,
  enqueueList: [...all, "enqueue-list"] as const,
};
