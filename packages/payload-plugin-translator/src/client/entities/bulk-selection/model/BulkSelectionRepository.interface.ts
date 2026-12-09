import type { CollectionSlug } from "../../../../types/wire/primitives.js";
import type { SelectionEntry } from "./SelectionEntry.types.js";

/**
 * One user's picks in one browser tab; another user never sees them, and another tab keeps its own.
 */
export interface BulkSelectionRepository {
  readonly survivesReload: boolean;

  read(collection: CollectionSlug): readonly SelectionEntry[];

  /**
   * Already-picked ids keep their place and stored title.
   */
  add(collection: CollectionSlug, entries: readonly SelectionEntry[]): readonly SelectionEntry[];

  remove(
    collection: CollectionSlug,
    ids: readonly SelectionEntry["id"][]
  ): readonly SelectionEntry[];

  clear(collection: CollectionSlug): readonly SelectionEntry[];
}
