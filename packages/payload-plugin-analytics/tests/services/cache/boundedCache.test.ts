import { describe, expect, it, vi } from "vitest";
import { createBoundedCache } from "../../../src/services/cache/boundedCache";

const clock = () => {
  let at = 0;
  return { now: () => at, advance: (ms: number) => (at += ms) };
};

describe("createBoundedCache", () => {
  it("drops an entry once it has expired", () => {
    const time = clock();
    const cache = createBoundedCache<number>({ ttlMs: 100, maxEntries: 10, now: time.now });
    cache.set("a", 1);
    time.advance(99);
    expect(cache.get("a")).toBe(1);
    time.advance(1);
    expect(cache.get("a")).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it("never holds more than maxEntries, evicting the oldest first", () => {
    const cache = createBoundedCache<number>({ ttlMs: 1_000, maxEntries: 2 });
    cache.set("a", 1);
    cache.set("b", 2);
    cache.set("c", 3);
    expect(cache.size).toBe(2);
    expect(cache.get("a")).toBeUndefined();
    expect(cache.get("c")).toBe(3);
  });

  it("evicts expired entries before live ones", () => {
    const time = clock();
    const cache = createBoundedCache<number>({ ttlMs: 100, maxEntries: 2, now: time.now });
    cache.set("old", 1);
    time.advance(100);
    cache.set("b", 2);
    cache.set("c", 3);
    expect(cache.get("b")).toBe(2);
    expect(cache.get("c")).toBe(3);
  });

  it("loads a missing value once and serves it from the cache after", async () => {
    const cache = createBoundedCache<string>({ ttlMs: 1_000, maxEntries: 2 });
    const loader = vi.fn(async () => "value");
    expect(await cache.load("k", loader)).toBe("value");
    expect(await cache.load("k", loader)).toBe("value");
    expect(loader).toHaveBeenCalledTimes(1);
  });
});
