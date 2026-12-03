import { describe, expect, it, vi } from "vitest";

import { recent } from "../src/dashboard/factories.js";
import type { RecentSpec } from "../src/types.js";
import { type Doc, memoryContext, readable } from "./viewer-list-memory.js";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { recentItems } = await import("../src/dashboard/kinds/recent.js");

const spec = (extra: Partial<RecentSpec> = {}) =>
  recent({ label: "Recent activity", collections: ["pages", "posts"], ...extra });

const context = (rows: Record<string, Doc[]> = {}, extra = {}) =>
  memoryContext({
    rows,
    collections: {
      pages: { useAsTitle: "title" },
      posts: {},
      playground: { timestamps: false },
      activity: { timestamps: false },
    },
    ...extra,
  });

describe("recent activity without the audit log", () => {
  it("reads each listed collection's viewer list, newest first, and merges them", async () => {
    const ctx = context({
      pages: [{ id: "a", title: "About", updatedAt: "2026-12-01T09:00:00Z" }],
      posts: [{ id: "b", updatedAt: "2026-12-01T11:00:00Z" }],
    });
    const items = await recentItems(ctx, spec());
    expect(items.map((item) => [item.title, item.who])).toEqual([
      ["b", undefined],
      ["About", undefined],
    ]);
    expect(ctx.asked).toEqual([
      {
        op: "rows",
        args: { collection: "pages" },
        read: { sort: "-updatedAt", limit: 8, depth: 0 },
      },
      {
        op: "rows",
        args: { collection: "posts" },
        read: { sort: "-updatedAt", limit: 8, depth: 0 },
      },
    ]);
  });

  it("skips a listed collection without timestamps, an unknown one and an unreadable one", async () => {
    const ctx = context({}, { permissions: readable("pages", "playground") });
    await recentItems(ctx, spec({ collections: ["pages", "playground", "posts", "unknown"] }));
    expect(ctx.asked.map(({ args }) => args.collection)).toEqual(["pages"]);
  });

  it("falls back when the viewer may not read the audit collection", async () => {
    const ctx = context(
      {},
      { custom: { auditLog: { slug: "activity" } }, permissions: readable("pages") }
    );
    await recentItems(ctx, spec());
    expect(ctx.asked.map(({ args }) => args.collection)).toEqual(["pages"]);
  });

  it("limits each list to the selected window when the spec asks", async () => {
    const ctx = context({}, { days: 7, permissions: readable("pages") });
    await recentItems(ctx, spec({ range: true }));
    expect(ctx.asked[0]?.args.where).toEqual({
      updatedAt: { greater_than_equal: ctx.range.from.toISOString() },
    });
  });

  it("follows the collection's draft rule unless the spec names one", async () => {
    const ctx = context({}, { permissions: readable("pages") });
    await recentItems(ctx, spec());
    await recentItems(ctx, spec({ draft: false }));
    expect(ctx.asked.map(({ args }) => args.draft)).toEqual([undefined, false]);
  });
});
