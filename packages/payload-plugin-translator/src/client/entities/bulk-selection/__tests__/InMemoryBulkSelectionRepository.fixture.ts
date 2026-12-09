import type { CollectionSlug } from "../../../../types/wire/primitives.js";
import type { BulkSelectionRepository } from "../model/BulkSelectionRepository.interface.js";
import type { SelectionEntry, UserId } from "../model/SelectionEntry.types.js";
import { withEntries, withoutIds } from "../model/selectionEntries.js";

export class InMemoryBulkSelectionRepository implements BulkSelectionRepository {
  readonly survivesReload = false;

  private readonly userId: UserId;
  private readonly store: Map<string, readonly SelectionEntry[]>;

  constructor(userId: UserId, store = new Map<string, readonly SelectionEntry[]>()) {
    this.userId = userId;
    this.store = store;
  }

  read(collection: CollectionSlug): readonly SelectionEntry[] {
    return this.store.get(this.keyOf(collection)) ?? [];
  }

  add(collection: CollectionSlug, entries: readonly SelectionEntry[]): readonly SelectionEntry[] {
    return this.put(collection, withEntries(this.read(collection), entries));
  }

  remove(collection: CollectionSlug, ids: readonly string[]): readonly SelectionEntry[] {
    return this.put(collection, withoutIds(this.read(collection), ids));
  }

  clear(collection: CollectionSlug): readonly SelectionEntry[] {
    return this.put(collection, []);
  }

  private put(collection: CollectionSlug, entries: readonly SelectionEntry[]) {
    this.store.set(this.keyOf(collection), entries);
    return entries;
  }

  private keyOf(collection: CollectionSlug): string {
    return `${this.userId}:${collection}`;
  }
}
