import type { Caller } from "@focus-reactive/payload-plugin-guard";
import { describe, expect, it, vi } from "vitest";
import { MAX_IDS_PER_QUERY } from "../../src/constants";
import { findDocsByIds } from "../../src/server/findDocsByIds";

function fakeCaller(docs: Array<Record<string, unknown>>) {
  const find = vi.fn(async (_args: { where: { id: { in: string[] } } }) => ({ docs }));
  return { find, caller: { find } as unknown as Caller };
}

describe("findDocsByIds", () => {
  it("returns no docs without querying when there are no ids", async () => {
    const { find, caller } = fakeCaller([]);
    expect(await findDocsByIds(caller, { collection: "posts", ids: [] })).toEqual([]);
    expect(find).not.toHaveBeenCalled();
  });

  it("queries every id at once as the caller", async () => {
    const { find, caller } = fakeCaller([{ id: 1 }]);
    await findDocsByIds(caller, { collection: "posts", ids: ["1", "2", "1"] });
    expect(find).toHaveBeenCalledWith({
      collection: "posts",
      where: { id: { in: ["1", "2"] } },
      depth: 0,
      pagination: false,
      locale: undefined,
      select: undefined,
    });
  });

  it("splits a long id list into bounded queries", async () => {
    const { find, caller } = fakeCaller([]);
    const ids = Array.from({ length: MAX_IDS_PER_QUERY + 1 }, (_, i) => String(i));
    await findDocsByIds(caller, { collection: "posts", ids });
    expect(find.mock.calls.map(([args]) => args.where.id.in.length)).toEqual([
      MAX_IDS_PER_QUERY,
      1,
    ]);
  });

  it("passes locale, select and depth through", async () => {
    const { find, caller } = fakeCaller([]);
    await findDocsByIds(caller, {
      collection: "posts",
      ids: ["1"],
      depth: 2,
      locale: "de",
      select: { title: true },
    });
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ depth: 2, locale: "de", select: { title: true } })
    );
  });

  it("drops docs without a string or number id", async () => {
    const { caller } = fakeCaller([{ id: 1 }, { id: "b" }, { id: null }, { title: "x" }]);
    const docs = await findDocsByIds(caller, { collection: "posts", ids: ["1", "b"] });
    expect(docs).toEqual([{ id: 1 }, { id: "b" }]);
  });

  it("narrows the id lookup with an extra where clause", async () => {
    const { find, caller } = fakeCaller([]);
    await findDocsByIds(caller, {
      collection: "posts",
      ids: ["1"],
      where: { _status: { equals: "published" } },
    });
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { and: [{ id: { in: ["1"] } }, { _status: { equals: "published" } }] },
      })
    );
  });
});
