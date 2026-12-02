import { describe, expect, it, vi } from "vitest";

import type { LegacyAdminKitOptions as AdminKitOptions } from "../src/types.js";
import { calls, fakeReq, readable } from "./dashboard-fakes.js";

vi.mock("@payloadcms/ui", () => ({ Link: () => null, Pill: () => null }));

const { loadStale } = await import("../src/dashboard/StaleWidget.js");

const now = new Date("2026-12-01T12:00:00Z");

const reqWith = (options: AdminKitOptions = {}) =>
  fakeReq({
    collections: {
      pages: { useAsTitle: "title", drafts: true },
      posts: {},
      plain: { timestamps: false },
      secret: { hidden: true },
    },
    options,
    find: ({ collection }) => ({
      docs: [{ id: `${String(collection)}-1`, title: "Old", updatedAt: "2026-01-01T00:00:00Z" }],
      totalDocs: 7,
    }),
  });

const stale = (collections?: string[]): AdminKitOptions => ({
  dashboard: { layouts: { default: [] }, stale: { collections: collections ?? [], days: 30 } },
});

describe("stale content", () => {
  it("reads every visible collection with timestamps the viewer can read, by default", async () => {
    const req = reqWith();
    const result = await loadStale(req, readable("pages", "posts", "plain", "secret"), now);
    expect(calls(req).map((args) => args.collection)).toEqual(["pages", "posts"]);
    expect(result.days).toBe(90);
    expect(result.totalDocs).toBe(14);
    expect(result.items.map((item) => item.key)).toEqual(["pages:pages-1", "posts:posts-1"]);
  });

  it("skips a listed collection without timestamps, an unknown slug and one the viewer cannot read", async () => {
    const req = reqWith(stale(["pages", "plain", "missing", "posts"]));
    const result = await loadStale(req, readable("pages", "plain"), now);
    expect(calls(req).map((args) => args.collection)).toEqual(["pages"]);
    expect(result.days).toBe(30);
    expect(result.totalDocs).toBe(7);
  });

  it("asks each collection for documents older than the cut-off, oldest first", async () => {
    const req = reqWith();
    await loadStale(req, readable("pages"), now);
    expect(calls(req)[0]).toMatchObject({
      collection: "pages",
      sort: "updatedAt",
      limit: 5,
      draft: true,
      overrideAccess: false,
    });
    expect(calls(req)[0]?.where).toEqual({ updatedAt: { less_than: "2026-09-02T12:00:00.000Z" } });
  });
});
