import type { KeyValueStore } from "./KeyValueStore.types.js";

const PROBE_KEY = "translator.bulk-selection.probe";

export function memoryStore(): KeyValueStore {
  const values = new Map<string, string>();
  return {
    get: (key) => values.get(key) ?? null,
    set: (key, value) => {
      values.set(key, value);
    },
    remove: (key) => {
      values.delete(key);
    },
    keys: () => [...values.keys()],
  };
}

function storeOf(storage: Storage): KeyValueStore {
  return {
    get: (key) => storage.getItem(key),
    set: (key, value) => storage.setItem(key, value),
    remove: (key) => storage.removeItem(key),
    keys: () => Array.from({ length: storage.length }, (_, index) => storage.key(index) ?? ""),
  };
}

export function usableStore(getStorage: () => Storage): KeyValueStore | null {
  try {
    const store = storeOf(getStorage());
    store.set(PROBE_KEY, "1");
    store.remove(PROBE_KEY);
    store.get(PROBE_KEY);
    return store;
  } catch {
    return null;
  }
}
