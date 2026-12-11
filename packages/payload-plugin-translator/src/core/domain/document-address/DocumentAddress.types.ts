/**
 * A document of a collection, named by the collection's slug and the document's id.
 */
export type CollectionAddress = {
  kind: "collection";
  collection: string;
  id: string;
};

/**
 * A Payload global: one document per slug, so it has no id.
 */
export type GlobalAddress = {
  kind: "global";
  global: string;
};

/**
 * The host document a request is about: a collection document or a global. It names the document
 * only; neither variant tells a provider how to translate.
 */
export type DocumentAddress = CollectionAddress | GlobalAddress;
