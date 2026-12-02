import { describe, expect, it, vi } from "vitest";

import { recent } from "../src/dashboard/factories.js";
import type { RecentSpec } from "../src/types.js";
import { calls, fakeReq, idsIn, page, range, readable } from "./dashboard-fakes.js";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { recentItems } = await import("../src/dashboard/kinds/recent.js");

const spec = (extra: Partial<RecentSpec> = {}) =>
  recent({ label: "Recent activity", collections: ["pages", "playground"], ...extra });

const event = (id: number, target: Record<string, unknown>, actor = "Ada") => ({
  id,
  occurredAt: new Date(Date.UTC(2026, 11, 1, 12, 0, 0) - id * 1000).toISOString(),
  actor: { label: actor },
  target,
});
const pageEvent = (id: number, docId: string) =>
  event(id, { kind: "collection", slug: "pages", docId, label: `Page ${docId}` });

const auditReq = (events: unknown[], visible: (id: string) => boolean = () => true) =>
  fakeReq({
    collections: {
      pages: { useAsTitle: "title" },
      playground: {},
      activity: { timestamps: false },
    },
    globals: ["header", "footer"],
    custom: { auditLog: { slug: "activity" } },
    find: (args) =>
      args.collection === "activity"
        ? { docs: page(args, events) }
        : {
            docs: idsIn(args)
              .filter(visible)
              .map((id) => ({ id })),
          },
    findGlobal: ({ slug }) => (slug === "header" ? { id: 1, nav: [] } : null),
  });

const auditReads = (req: ReturnType<typeof auditReq>) =>
  calls(req).filter((args) => args.collection === "activity");

describe("recent activity", () => {
  it("reads the audit collection named in custom.auditLog.slug, newest first, without counting", async () => {
    const req = auditReq([]);
    await recentItems(req, readable("activity", "pages"), spec());
    expect(calls(req)[0]).toMatchObject({
      collection: "activity",
      sort: ["-occurredAt", "-id"],
      where: {
        and: [
          { "target.kind": { in: ["collection", "global"] } },
          { "target.slug": { in: ["pages", "playground"] } },
        ],
      },
      limit: 50,
      page: 1,
      pagination: false,
      overrideAccess: false,
      user: req.user,
    });
  });

  it("drops events whose target the viewer cannot read, and non-document events", async () => {
    const req = auditReq(
      [
        event(1, { kind: "collection", slug: "pages", docId: "a", label: "About" }),
        event(2, { kind: "collection", slug: "pages", docId: "secret", label: "Secret" }),
        event(3, { kind: "collection", slug: "playground", docId: "p", label: "Play" }),
        event(4, { kind: "global", slug: "header" }, "Bo"),
        event(5, { kind: "global", slug: "footer" }),
        event(6, { kind: "auth", slug: "users", docId: "u1" }),
      ],
      (id) => id !== "secret"
    );
    const items = await recentItems(req, readable("activity", "pages"), spec());
    expect(items).toEqual([
      expect.objectContaining({ title: "About", who: "Ada", href: "/admin/collections/pages/a" }),
      expect.objectContaining({ title: "Global header", who: "Bo", href: "/admin/globals/header" }),
    ]);
  });

  it("shows only the newest event of each document", async () => {
    const req = auditReq([
      pageEvent(1, "a"),
      pageEvent(2, "b"),
      pageEvent(3, "a"),
      event(4, { kind: "global", slug: "header" }),
      event(5, { kind: "global", slug: "header" }),
    ]);
    const items = await recentItems(req, readable("activity", "pages"), spec());
    expect(items.map((item) => item.key)).toEqual(["1", "2", "4"]);
  });

  it("keeps reading past repeated events until the limit of distinct documents is met", async () => {
    const repeats = Array.from({ length: 50 }, (_, index) => pageEvent(index + 1, "a"));
    const req = auditReq([...repeats, pageEvent(51, "b"), pageEvent(52, "c")]);
    const items = await recentItems(req, readable("activity", "pages"), spec({ limit: 2 }));
    expect(items.map((item) => item.title)).toEqual(["Page a", "Page b"]);
    expect(auditReads(req).map((args) => args.page)).toEqual([1, 2]);
  });

  it("finds a readable event behind more unreadable ones than one read holds", async () => {
    const hidden = Array.from({ length: 55 }, (_, index) => pageEvent(index + 1, `hidden${index}`));
    const req = auditReq([...hidden, pageEvent(56, "seen")], (id) => id === "seen", {
      dashboard: { layouts: { default: [] }, recent: { limit: 1 } },
    });
    const items = await recentItems(req, readable("activity", "pages"), spec());
    expect(items.map((item) => item.title)).toEqual(["Page seen"]);
  });

  it("stops after five reads when the viewer can read almost nothing", async () => {
    const hidden = Array.from({ length: 400 }, (_, index) =>
      pageEvent(index + 1, `hidden${index}`)
    );
    const req = auditReq(hidden, () => false);
    expect(await recentItems(req, readable("activity", "pages"), spec())).toEqual([]);
    expect(auditReads(req)).toHaveLength(5);
  });

  it("falls back to updatedAt when the audit-log plugin is absent", async () => {
    const req = fakeReq({
      collections: { pages: { useAsTitle: "title" }, posts: {}, playground: {} },
      find: ({ collection }) =>
        collection === "pages"
          ? { docs: [{ id: "a", title: "About", updatedAt: "2026-12-01T09:00:00Z" }] }
          : { docs: [{ id: "b", updatedAt: "2026-12-01T11:00:00Z" }] },
    });
    const items = await recentItems(
      req,
      readable("pages", "posts"),
      spec({ collections: ["pages", "posts"] })
    );
    expect(items.map((item) => [item.title, item.who])).toEqual([
      ["b", undefined],
      ["About", undefined],
    ]);
    expect(
      calls(req)
        .map((args) => args.collection)
        .sort()
    ).toEqual(["pages", "posts"]);
    expect(calls(req)[0]).toMatchObject({
      sort: "-updatedAt",
      pagination: false,
      overrideAccess: false,
    });
  });

  it("skips a listed collection without timestamps in the updatedAt fallback", async () => {
    const req = fakeReq({
      collections: { pages: {}, playground: { timestamps: false } },
      find: () => ({ docs: [{ id: "a", updatedAt: "2026-12-01T09:00:00Z" }] }),
    });
    const items = await recentItems(
      req,
      readable("pages", "playground"),
      spec({ collections: ["pages", "playground", "unknown"] })
    );
    expect(items).toHaveLength(1);
    expect(calls(req).map((args) => args.collection)).toEqual(["pages"]);
  });

  it("falls back when the viewer may not read the audit collection", async () => {
    const req = auditReq([]);
    await recentItems(req, readable("pages"), spec());
    expect(calls(req).map((args) => args.collection)).toEqual(["pages"]);
  });

  it("limits both sources to the selected window when the spec asks", async () => {
    const window = range(7);
    const audit = auditReq([]);
    await recentItems(audit, readable("activity", "pages"), spec({ range: true }), window);
    expect(calls(audit)[0]?.where).toEqual({
      and: [
        { "target.kind": { in: ["collection", "global"] } },
        { "target.slug": { in: ["pages", "playground"] } },
        { occurredAt: { greater_than_equal: window.from.toISOString() } },
      ],
    });

    const plain = fakeReq({ collections: { pages: {} } });
    await recentItems(plain, readable("pages"), spec({ range: true }), window);
    expect(calls(plain)[0]?.where).toEqual({
      updatedAt: { greater_than_equal: window.from.toISOString() },
    });
  });
});
