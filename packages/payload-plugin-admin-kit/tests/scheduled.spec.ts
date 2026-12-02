import type { SanitizedPermissions } from "payload";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { calls, fakeReq, idsIn, page, readable } from "./dashboard-fakes.js";

const access = vi.hoisted(() => ({
  mayUpdate: (_target: string): boolean => true,
}));

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));
vi.mock("payload", () => ({
  docAccessOperation: vi.fn(
    async ({ id, collection }: { id: string; collection: { config: { slug: string } } }) => ({
      update: access.mayUpdate(`${collection.config.slug}:${id}`),
    })
  ),
  docAccessOperationGlobal: vi.fn(async ({ globalConfig }: { globalConfig: { slug: string } }) => ({
    update: access.mayUpdate(`global:${globalConfig.slug}`),
  })),
}));

const { docAccessOperation, docAccessOperationGlobal } = await import("payload");
const { scheduledTargets, loadScheduled: loadRows } =
  await import("../src/dashboard/kinds/scheduled.js");

const loadScheduled = (
  req: Parameters<typeof scheduledTargets>[0],
  permissions: SanitizedPermissions | undefined,
  now: Date,
  spec: Parameters<typeof scheduledTargets>[1] = {}
) => scheduledTargets(req, spec, { permissions, now });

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
        return { docs: page(args, jobs) };
      }
      return {
        docs: idsIn(args)
          .filter((id) => visible(args.collection as string, id))
          .map((id) => ({ id, title: `Page ${id}` })),
      };
    },
    findGlobal: ({ slug }) => (slug === "header" ? (global ?? { id: 1, nav: [] }) : null),
  });

const jobReads = (req: ReturnType<typeof reqWith>) =>
  calls(req).filter((args) => args.collection === "payload-jobs");

beforeEach(() => {
  access.mayUpdate = () => true;
  vi.mocked(docAccessOperation).mockClear();
  vi.mocked(docAccessOperationGlobal).mockClear();
});

describe("scheduled items", () => {
  it("asks for pending schedulePublish jobs only, soonest first, without counting them", async () => {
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
      sort: ["waitUntil", "id"],
      limit: 50,
      page: 1,
      pagination: false,
      depth: 0,
      overrideAccess: true,
    });
  });

  it("lists all eleven scheduled documents of one collection, read as the viewer", async () => {
    const jobs = Array.from({ length: 11 }, (_, index) =>
      docJob(index + 1, "pages", `p${index + 1}`)
    );
    const req = reqWith(jobs, () => true);
    const { items, incomplete } = await loadScheduled(req, readable("pages"), now);
    expect(items.map((item) => item.title)).toEqual(jobs.map((_, index) => `Page p${index + 1}`));
    expect(incomplete).toBe(false);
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
    const { items } = await loadScheduled(req, readable("pages"), now);
    expect(items.map((item) => item.key)).toEqual(["1"]);
    expect(calls(req).some((args) => args.collection === "playground")).toBe(false);
  });

  it("checks globals by reading them as the viewer", async () => {
    const req = reqWith(
      [job(1, { type: "unpublish", global: "header" }), job(2, { global: "footer" })],
      () => true
    );
    const { items } = await loadScheduled(req, readable(), now);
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

  it("finds a readable job behind fifty unreadable ones", async () => {
    const hidden = Array.from({ length: 50 }, (_, index) =>
      docJob(index + 1, "pages", `hidden${index + 1}`)
    );
    const req = reqWith([...hidden, docJob(51, "pages", "seen")], (_, id) => id === "seen");
    const { items, incomplete } = await loadScheduled(req, readable("pages"), now);
    expect(items.map((item) => item.key)).toEqual(["51"]);
    expect(incomplete).toBe(false);
    expect(jobReads(req).map((args) => args.page)).toEqual([1, 2]);
  });

  it("stops after five batches and says the list may be longer", async () => {
    const hidden = Array.from({ length: 300 }, (_, index) =>
      docJob(index + 1, "pages", `hidden${index + 1}`)
    );
    const req = reqWith(hidden, () => false);
    const { items, incomplete } = await loadScheduled(req, readable("pages"), now);
    expect(items).toEqual([]);
    expect(incomplete).toBe(true);
    expect(jobReads(req).map((args) => args.page)).toEqual([1, 2, 3, 4, 5]);
  });

  it("shows fifty rows and flags a longer list only when there are more than fifty", async () => {
    const jobs = (count: number) =>
      Array.from({ length: count }, (_, index) => docJob(index + 1, "pages", `p${index + 1}`));

    const exact = await loadScheduled(
      reqWith(jobs(50), () => true),
      readable("pages"),
      now
    );
    expect(exact.items).toHaveLength(50);
    expect(exact.incomplete).toBe(false);

    const more = await loadScheduled(
      reqWith(jobs(60), () => true),
      readable("pages"),
      now
    );
    expect(more.items).toHaveLength(50);
    expect(more.incomplete).toBe(true);
  });

  it("lists a document only when the viewer may publish it, as Payload's Schedule drawer does", async () => {
    access.mayUpdate = (target) => target !== "pages:readonly";
    const req = reqWith(
      [docJob(1, "pages", "mine"), docJob(2, "pages", "readonly"), docJob(3, "playground", "p")],
      () => true
    );
    const permissions = readable("pages", "playground");
    Object.assign(permissions.collections?.playground ?? {}, { update: false });

    const { items } = await loadScheduled(req, permissions, now);

    expect(items.map((item) => item.key)).toEqual(["1"]);
    expect(docAccessOperation).toHaveBeenCalledWith(
      expect.objectContaining({ id: "readonly", data: { _status: "published" }, req })
    );
    expect(vi.mocked(docAccessOperation).mock.calls.map(([args]) => args.id)).not.toContain("p");
  });

  it("narrows to the listed collections, globals and job queue", async () => {
    const req = reqWith(
      [docJob(1, "pages", "a"), job(2, { global: "header" }), docJob(3, "playground", "p")],
      () => true
    );
    const { items } = await loadScheduled(req, readable("pages", "playground"), now, {
      collections: ["pages"],
      globals: [],
      queue: "scheduled-publish",
    });
    expect(items.map((item) => item.key)).toEqual(["1"]);
    expect(jobReads(req)[0]?.where).toEqual({
      and: [
        { taskSlug: { equals: "schedulePublish" } },
        { waitUntil: { greater_than: now.toISOString() } },
        { completedAt: { exists: false } },
        { hasError: { not_equals: true } },
        { queue: { equals: "scheduled-publish" } },
      ],
    });
  });

  it("drops a global the viewer may read but not publish", async () => {
    access.mayUpdate = (target) => target !== "global:header";
    const req = reqWith([job(1, { global: "header" })], () => true);

    const { items } = await loadScheduled(req, readable(), now);

    expect(items).toEqual([]);
    expect(docAccessOperationGlobal).toHaveBeenCalledTimes(1);
  });
  it("shows the publish time on a 24-hour UTC clock whatever the locale", async () => {
    const req = reqWith(
      [{ ...docJob(1, "pages", "a"), waitUntil: "2026-12-05T21:00:00.000Z" }],
      () => true
    );
    const ctx = {
      req,
      permissions: readable("pages"),
      range: undefined as never,
      options: {},
      key: "s",
    };
    const result = await loadRows(ctx, { kind: "scheduled", label: "Scheduled" });
    expect(result).toMatchObject({
      model: { rows: [{ meta: 'adminKit:scheduledPublish {"time":"21:00 UTC"}' }] },
    });
  });
});
