interface Entry {
  value: unknown;
  tags: string[];
}

const entries = new Map<string, Entry>();
let revalidated = 0;

export const cachedKeys = () => [...entries.keys()];

export const clearCache = () => entries.clear();

export const revalidations = () => revalidated;

export const unstable_cache =
  <T>(compute: () => Promise<T>, keyParts: string[], options: { tags?: string[] } = {}) =>
  async (): Promise<T> => {
    const key = keyParts.join("/");
    const entry = entries.get(key);
    if (entry) {
      return entry.value as T;
    }
    const value = await compute();
    entries.set(key, { value, tags: options.tags ?? [] });
    return value;
  };

export const revalidateTag = (tag: string) => {
  revalidated += 1;
  for (const [key, entry] of entries) {
    if (entry.tags.includes(tag)) {
      entries.delete(key);
    }
  }
};
