import type { CollectionSlug } from "../../../../types/wire/primitives.js";
import type { UserId } from "../model/SelectionEntry.types.js";
import type { KeyValueStore } from "./KeyValueStore.types.js";

const PREFIX = "translator.bulk-selection.v1:";

export const selectionKeyOf = (userId: UserId | null, collection: CollectionSlug): string => {
  return `${PREFIX}${encodeURIComponent(userId ?? "")}:${collection}`;
};

const ownerOf = (key: string): string | null => {
  if (!key.startsWith(PREFIX)) return null;
  const [owner] = key.slice(PREFIX.length).split(":", 1);
  return owner === undefined ? null : decodeURIComponent(owner);
};

export function sweepOtherUsers(store: KeyValueStore, userId: UserId): void {
  for (const key of store.keys()) {
    const owner = ownerOf(key);
    if (owner !== null && owner !== userId) store.remove(key);
  }
}
