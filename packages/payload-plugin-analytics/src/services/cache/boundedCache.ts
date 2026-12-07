interface Entry<V> {
  value: V;
  expiresAt: number;
}

export interface BoundedCacheOptions {
  ttlMs: number;
  maxEntries: number;
  now?: () => number;
}

export interface BoundedCache<V> {
  get(key: string): V | undefined;
  set(key: string, value: V): V;
  load(key: string, loader: () => Promise<V>): Promise<V>;
  clear(): void;
  readonly size: number;
}

// Map keeps insertion order, so the first key is the oldest entry; expired entries go first.
export function createBoundedCache<V>({
  ttlMs,
  maxEntries,
  now = () => Date.now(),
}: BoundedCacheOptions): BoundedCache<V> {
  const entries = new Map<string, Entry<V>>();

  const evict = () => {
    const at = now();
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= at) entries.delete(key);
    }
    while (entries.size > maxEntries) {
      const oldest = entries.keys().next().value as string;
      entries.delete(oldest);
    }
  };

  const get = (key: string) => {
    const hit = entries.get(key);
    if (!hit) return undefined;
    if (hit.expiresAt > now()) return hit.value;
    entries.delete(key);
    return undefined;
  };

  const set = (key: string, value: V) => {
    entries.delete(key);
    entries.set(key, { value, expiresAt: now() + ttlMs });
    evict();
    return value;
  };

  return {
    get,
    set,
    async load(key, loader) {
      const hit = get(key);
      return hit === undefined ? set(key, await loader()) : hit;
    },
    clear: () => entries.clear(),
    get size() {
      return entries.size;
    },
  };
}
