import { describe, expect, it, vi } from "vitest";

import { stale } from "../src/dashboard/factories.js";
import { calls, fakeReq, readable } from "./dashboard-fakes.js";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { staleItems } = await import("../src/dashboard/kinds/stale.js");

const now = new Date("2026-12-01T12:00:00Z");

const reqWith = () =>
  fakeReq({
    collections: {
      pages: { useAsTitle: "title", drafts: true },
      posts: {},
      plain: { timestamps: false },
      secret: { hidden: true },
    },
    find: ({ collection }) => ({
      docs: [{ id: `${String(collection)}-1`, title: "Old", updatedAt: "2026-01-01T00:00:00Z" }],
      totalDocs: 7,
    }),
  });

const spec = (collections: string[], days = 30) => stale({ label: "Stale", collections, days });

describe("stale content", () => {
  it("reads each listed collection the viewer can read, oldest across them first", async () => {
    const req = reqWith();
    const result = await staleItems(
      req,
      readable("pages", "posts", "plain", "secret"),
      spec(["pages", "posts"], 90),
      now
    );
    expect(calls(req).map((args) => args.collection)).toEqual(["pages", "posts"]);
    expect(result.totalDocs).toBe(14);
    expect(result.items.map((item) => item.key)).toEqual(["pages:pages-1", "posts:posts-1"]);
  });

  it("skips a listed collection without timestamps, an unknown slug and one the viewer cannot read", async () => {
    const req = reqWith();
    const result = await staleItems(
      req,
      readable("pages", "plain"),
      spec(["pages", "plain", "missing", "posts"]),
      now
    );
    expect(calls(req).map((args) => args.collection)).toEqual(["pages"]);
    expect(result.totalDocs).toBe(7);
  });

  it("asks each collection for documents older than the cut-off, oldest first", async () => {
    const req = reqWith();
    await staleItems(req, readable("pages"), spec(["pages"], 90), now);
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
