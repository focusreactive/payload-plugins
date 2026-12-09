import { describe, expect, it, vi } from "vitest";

import {
  createPreparedRows,
  PREPARED_ROW_KEPT_MS,
} from "../../src/admin/inlineEditing/preparedRows";

const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

const deferred = () => {
  let finish: (value: string) => void = () => undefined;
  const promise = new Promise<string>((resolve) => {
    finish = resolve;
  });
  return { promise, resolve: (value: string) => finish(value) };
};

describe("the states of new rows prepared before they are added", () => {
  it("builds a row once however often it is asked for, and gives it to the first add alone", async () => {
    const prepared = createPreparedRows<string>();
    const build = vi.fn(async () => "built");

    prepared.prepare("hero", build);
    prepared.prepare("hero", build);

    expect(build).toHaveBeenCalledTimes(1);
    expect(await prepared.take("hero")).toBe("built");
    expect(prepared.take("hero")).toBeUndefined();
  });

  it("builds one row at a time and, of those asked meanwhile, only the latest", async () => {
    const prepared = createPreparedRows<string>();
    const first = deferred();
    const builds = { cards: vi.fn(async () => "cards"), hero: vi.fn(() => first.promise) };
    const quote = vi.fn(async () => "quote");

    prepared.prepare("hero", builds.hero);
    prepared.prepare("cards", builds.cards);
    prepared.prepare("quote", quote);
    expect(quote).not.toHaveBeenCalled();
    first.resolve("hero");
    await settled();

    expect(builds.cards).not.toHaveBeenCalled();
    expect(quote).toHaveBeenCalledTimes(1);
    expect(await prepared.take("quote")).toBe("quote");
  });

  it("drops a waiting row once it is taken, so the add that took it builds it alone", async () => {
    const prepared = createPreparedRows<string>();
    const first = deferred();
    const cards = vi.fn(async () => "cards");

    prepared.prepare("hero", () => first.promise);
    prepared.prepare("cards", cards);
    expect(prepared.take("cards")).toBeUndefined();
    first.resolve("hero");
    await settled();

    expect(cards).not.toHaveBeenCalled();
  });

  it("forgets a row that failed to build and one kept too long", async () => {
    let now = 0;
    const prepared = createPreparedRows<string>(() => now);

    prepared.prepare("failed", () => Promise.reject(new Error("no state")));
    await settled();
    prepared.prepare("old", async () => "old");
    await settled();
    now += PREPARED_ROW_KEPT_MS;

    expect(prepared.take("failed")).toBeUndefined();
    expect(prepared.take("old")).toBeUndefined();
  });
});
