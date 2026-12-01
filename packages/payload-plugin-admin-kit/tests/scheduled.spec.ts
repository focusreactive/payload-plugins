import { describe, expect, it, vi } from "vitest";

import { calls, fakeReq, idsIn, readable } from "./dashboard-fakes.js";

vi.mock("@payloadcms/ui", () => ({ Link: () => null, Pill: () => null }));

const { loadScheduled } = await import("../src/dashboard/ScheduledWidget.js");

const now = new Date("2026-12-01T12:00:00Z");
const job = (id: number, input: Record<string, unknown>) => ({
  id,
  waitUntil: new Date(now.getTime() + id * 60_000).toISOString(),
  input,
});
const docJob = (id: number, collection: string, docId: string) =>
  job(id, { type: "publish", doc: { relationTo: collection, value: docId } });

const reqWith = (
  jobs: unknown[],
  visible: (collection: string, id: string) => boolean,
  global?: unknown
) =>
  fakeReq({
    collections: { pages: { useAsTitle: "title", drafts: true }, playground: {} },
    globals: ["header", "footer"],
    find: (args) => {
      if (args.collection === "payload-jobs") {
        return { docs: jobs };
      }
      return {
        docs: idsIn(args)
          .filter((id) => visible(args.collection as string, id))
          .map((id) => ({ id, title: `Page ${id}` })),
      };
    },
    findGlobal: ({ slug }) => (slug === "header" ? (global ?? { id: 1, nav: [] }) : null),
  });

describe("scheduled items", () => {
  it("asks for pending schedulePublish jobs only, soonest first", async () => {
    const req = reqWith([], () => true);
    await loadScheduled(req, readable("pages"), now);
    expect(calls(req)[0]).toEqual({
      collection: "payload-jobs",
      where: {
        and: [
          { taskSlug: { equals: "schedulePublish" } },
          { waitUntil: { greater_than: now.toISOString() } },
          { completedAt: { exists: false } },
          { hasError: { not_equals: true } },
        ],
      },
      sort: "waitUntil",
      limit: 50,
      depth: 0,
      overrideAccess: true,
    });
  });

  it("lists all eleven scheduled documents of one collection, read as the viewer", async () => {
    const jobs = Array.from({ length: 11 }, (_, index) =>
      docJob(index + 1, "pages", `p${index + 1}`)
    );
    const req = reqWith(jobs, () => true);
    const items = await loadScheduled(req, readable("pages"), now);
    expect(items.map((item) => item.title)).toEqual(jobs.map((_, index) => `Page p${index + 1}`));
    const pagesRead = calls(req).find((args) => args.collection === "pages");
    expect(pagesRead).toMatchObject({
      limit: 11,
      pagination: false,
      draft: true,
      overrideAccess: false,
      user: req.user,
    });
    expect(items[0]).toMatchObject({ href: "/admin/collections/pages/p1", type: "publish" });
  });

  it("drops a document the viewer cannot read and a collection they may not read", async () => {
    const req = reqWith(
      [docJob(1, "pages", "seen"), docJob(2, "pages", "hidden"), docJob(3, "playground", "x")],
      (_, id) => id !== "hidden"
    );
    const items = await loadScheduled(req, readable("pages"), now);
    expect(items.map((item) => item.key)).toEqual(["1"]);
    expect(calls(req).some((args) => args.collection === "playground")).toBe(false);
  });

  it("checks globals by reading them as the viewer", async () => {
    const req = reqWith(
      [job(1, { type: "unpublish", global: "header" }), job(2, { global: "footer" })],
      () => true
    );
    const items = await loadScheduled(req, readable(), now);
    expect(items).toEqual([
      expect.objectContaining({
        title: "Global header",
        href: "/admin/globals/header",
        type: "unpublish",
      }),
    ]);
    expect(req.payload.findGlobal).toHaveBeenCalledWith(
      expect.objectContaining({ slug: "footer", overrideAccess: false, user: req.user })
    );
  });

  it("keeps the shared request's locale after parallel reads", async () => {
    const req = reqWith([docJob(1, "pages", "a"), job(2, { global: "header" })], () => true);
    await loadScheduled(req, readable("pages"), now);
    expect(req.fallbackLocale).toBe(false);
    expect(req.locale).toBe("en");
  });
});
