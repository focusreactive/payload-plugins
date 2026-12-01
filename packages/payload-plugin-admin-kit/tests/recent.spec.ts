import { describe, expect, it, vi } from "vitest";

import { calls, fakeReq, idsIn, readable } from "./dashboard-fakes.js";

vi.mock("@payloadcms/ui", () => ({ Link: () => null, Pill: () => null }));

const { loadRecent } = await import("../src/dashboard/RecentActivityWidget.js");

const event = (id: number, target: Record<string, unknown>, actor = "Ada") => ({
  id,
  occurredAt: `2026-12-01T10:0${id}:00Z`,
  actor: { label: actor },
  target,
});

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
        ? { docs: events }
        : {
            docs: idsIn(args)
              .filter(visible)
              .map((id) => ({ id })),
          },
    findGlobal: ({ slug }) => (slug === "header" ? { id: 1, nav: [] } : null),
  });

describe("recent activity", () => {
  it("reads the audit collection named in custom.auditLog.slug, newest first, documents only", async () => {
    const req = auditReq([]);
    await loadRecent(req, readable("activity", "pages"));
    expect(calls(req)[0]).toMatchObject({
      collection: "activity",
      sort: "-occurredAt",
      where: { and: [{ "target.kind": { in: ["collection", "global"] } }] },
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
    const items = await loadRecent(req, readable("activity", "pages"));
    expect(items).toEqual([
      expect.objectContaining({ title: "About", who: "Ada", href: "/admin/collections/pages/a" }),
      expect.objectContaining({ title: "Global header", who: "Bo", href: "/admin/globals/header" }),
    ]);
  });

  it("falls back to updatedAt when the audit-log plugin is absent", async () => {
    const req = fakeReq({
      collections: { pages: { useAsTitle: "title" }, posts: {}, playground: {} },
      find: ({ collection }) =>
        collection === "pages"
          ? { docs: [{ id: "a", title: "About", updatedAt: "2026-12-01T09:00:00Z" }] }
          : { docs: [{ id: "b", updatedAt: "2026-12-01T11:00:00Z" }] },
    });
    const items = await loadRecent(req, readable("pages", "posts"));
    expect(items.map((item) => [item.title, item.who])).toEqual([
      ["b", undefined],
      ["About", undefined],
    ]);
    expect(
      calls(req)
        .map((args) => args.collection)
        .sort()
    ).toEqual(["pages", "posts"]);
    expect(calls(req)[0]).toMatchObject({ sort: "-updatedAt", overrideAccess: false });
  });

  it("falls back when the viewer may not read the audit collection", async () => {
    const req = auditReq([]);
    await loadRecent(req, readable("pages"));
    expect(calls(req).map((args) => args.collection)).toEqual(["pages"]);
  });
});
