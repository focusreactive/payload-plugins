import { describe, expect, it, vi } from "vitest";

import { stale } from "../src/dashboard/factories.js";
import { memoryContext, readable } from "./viewer-list-memory.js";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { staleItems } = await import("../src/dashboard/kinds/stale.js");

const now = new Date("2026-12-01T12:00:00Z");

const old = (collection: string) =>
  Array.from({ length: 7 }, (_, index) => ({
    id: `${collection}-${index + 1}`,
    title: "Old",
    updatedAt: `2026-01-0${index + 1}T00:00:00Z`,
  }));

const context = (permissions = readable("pages", "posts")) =>
  memoryContext({
    rows: { pages: old("pages"), posts: old("posts") },
    collections: {
      pages: { useAsTitle: "title", drafts: true },
      posts: {},
      plain: { timestamps: false },
      secret: { hidden: true },
    },
    permissions,
  });

const spec = (collections: string[], days = 30) => stale({ label: "Stale", collections, days });

describe("stale content", () => {
  it("reads each listed collection the viewer can read, oldest across them first", async () => {
    const ctx = context(readable("pages", "posts", "plain", "secret"));
    const result = await staleItems(ctx, spec(["pages", "posts"], 90), now);
    expect(ctx.asked.map(({ args }) => args.collection)).toEqual(["pages", "posts"]);
    expect(result.totalDocs).toBe(14);
    expect(result.items.map((item) => item.key)).toEqual([
      "pages:pages-1",
      "posts:posts-1",
      "pages:pages-2",
      "posts:posts-2",
      "pages:pages-3",
    ]);
  });

  it("skips a listed collection without timestamps, an unknown slug and one the viewer cannot read", async () => {
    const ctx = context(readable("pages", "plain"));
    const result = await staleItems(ctx, spec(["pages", "plain", "missing", "posts"]), now);
    expect(ctx.asked.map(({ args }) => args.collection)).toEqual(["pages"]);
    expect(result.totalDocs).toBe(7);
  });

  it("asks each viewer list for documents older than the cut-off, oldest first", async () => {
    const ctx = context(readable("pages"));
    await staleItems(ctx, spec(["pages"], 90), now);
    expect(ctx.asked).toEqual([
      {
        op: "rows",
        args: {
          collection: "pages",
          where: { updatedAt: { less_than: "2026-09-02T12:00:00.000Z" } },
        },
        read: { sort: "updatedAt", limit: 5, depth: 0 },
      },
    ]);
  });

  it("asks for the drafts the spec names instead of the collection's rule", async () => {
    const ctx = context(readable("pages"));
    await staleItems(ctx, { ...spec(["pages"]), draft: false }, now);
    expect(ctx.asked[0]?.args.draft).toBe(false);
  });
});
