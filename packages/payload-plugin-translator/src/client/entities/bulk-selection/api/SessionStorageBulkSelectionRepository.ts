import type { CollectionSlug } from "../../../../types/wire/primitives.js";
import type { BulkSelectionRepository } from "../model/BulkSelectionRepository.interface.js";
import type { SelectionEntry, UserId } from "../model/SelectionEntry.types.js";
import { SelectionWriteRefusedError } from "../model/SelectionWriteRefusedError.js";
import { withEntries, withoutIds } from "../model/selectionEntries.js";
import type { KeyValueStore } from "./KeyValueStore.types.js";
import { selectionKeyOf, sweepOtherUsers } from "./selectionKeys.js";
import { memoryStore, usableStore } from "./selectionStores.js";
import { parseStoredEntries } from "./storedEntries.js";

type Backing = { store: KeyValueStore; survivesReload: boolean };

export class SessionStorageBulkSelectionRepository implements BulkSelectionRepository {
  private resolved: Backing | null = null;
  private readonly userId: UserId | null;
  private readonly getStorage: () => Storage;

  constructor(userId: UserId | null, getStorage: () => Storage = () => globalThis.sessionStorage) {
    this.userId = userId;
    this.getStorage = getStorage;
  }

  get survivesReload(): boolean {
    return this.backing().survivesReload;
  }

  read(collection: CollectionSlug): readonly SelectionEntry[] {
    return this.entriesOf(this.backing().store, collection);
  }

  add(collection: CollectionSlug, entries: readonly SelectionEntry[]): readonly SelectionEntry[] {
    return this.write(collection, (current) => withEntries(current, entries));
  }

  remove(collection: CollectionSlug, ids: readonly string[]): readonly SelectionEntry[] {
    return this.write(collection, (current) => withoutIds(current, ids));
  }

  clear(collection: CollectionSlug): readonly SelectionEntry[] {
    return this.write(collection, () => []);
  }

  private write(
    collection: CollectionSlug,
    change: (current: readonly SelectionEntry[]) => readonly SelectionEntry[]
  ): readonly SelectionEntry[] {
    const { store } = this.backing();
    const next = change(this.entriesOf(store, collection));
    try {
      store.set(this.keyOf(collection), JSON.stringify(next));
    } catch {
      throw new SelectionWriteRefusedError();
    }
    return next;
  }

  private entriesOf(store: KeyValueStore, collection: CollectionSlug): readonly SelectionEntry[] {
    const key = this.keyOf(collection);
    const text = store.get(key);
    if (text === null) return [];
    const entries = parseStoredEntries(text);
    if (entries === null) store.remove(key);
    return entries ?? [];
  }

  private keyOf(collection: CollectionSlug): string {
    return selectionKeyOf(this.userId, collection);
  }

  private backing(): Backing {
    this.resolved ??= this.resolve();
    return this.resolved;
  }

  private resolve(): Backing {
    const { userId } = this;
    const store = userId === null ? null : usableStore(this.getStorage);
    if (userId === null || store === null) return { store: memoryStore(), survivesReload: false };
    sweepOtherUsers(store, userId);
    return { store, survivesReload: true };
  }
}
