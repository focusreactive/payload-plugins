/**
 * The `slug` and `id` a store keeps a document under; a global's slug carries the `global:` prefix.
 * Minted only by `storedKeyOf`.
 */
export type StoredDocumentKey = {
  readonly slug: string;
  readonly id: string;
  readonly storedDocumentKey: true;
};
