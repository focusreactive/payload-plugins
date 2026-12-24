import { aggregate, viewerList } from "@focus-reactive/payload-plugin-admin-kit";
import type { CollectionConfig, PayloadRequest, TypedUser, Where } from "payload";
import { combineWhereConstraints, transformWhereQuery, validateWhereQuery } from "payload/shared";
import * as qs from "qs-esm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { type AdminKitBoot, bootAdminKit } from "./boot";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-02T12:00:00Z");
const WINDOW = {
  field: "createdAt",
  from: new Date("2026-11-04T00:00:00Z"),
  to: new Date("2026-12-04T00:00:00Z"),
};

type Role = { role?: string } | null;

const baseFilterCalls: unknown[] = [];
const hideArchived: Where = { archived: { not_equals: true } };

const notes: CollectionConfig = {
  slug: "notes",
  admin: {
    useAsTitle: "title",
    pagination: { defaultLimit: 10 },
    baseListFilter: (args) => {
      baseFilterCalls.push(args);
      return hideArchived;
    },
  },
  enableQueryPresets: true,
  versions: { drafts: true },
  access: {
    read: ({ req }) =>
      (req.user as Role)?.role === "admin"
        ? true
        : req.user
          ? { owner: { equals: req.user.id } }
          : false,
  },
  fields: [
    { name: "title", type: "text" },
    { name: "category", type: "text" },
    { name: "archived", type: "checkbox" },
    { name: "owner", type: "relationship", relationTo: "users" },
  ],
};

const tickets: CollectionConfig = {
  slug: "tickets",
  fields: [{ name: "topic", type: "text" }],
};

const secrets: CollectionConfig = {
  slug: "secrets",
  access: { read: ({ req }) => (req.user as Role)?.role === "admin" },
  fields: [{ name: "title", type: "text" }],
};

let kit: AdminKitBoot;
let admin: TypedUser;
let editor: TypedUser;
const presets: Record<"one" | "two", { id: string | number; where: Where }> = {} as never;

const branch = (...conditions: Where[]): Where => ({ and: conditions });
const builderWheres = {
  one: { or: [branch({ category: { equals: "x" } })] },
  two: {
    or: [
      branch({ category: { equals: "x" } }),
      branch({ category: { equals: "y" } }, { title: { like: "Mine" } }),
    ],
  },
} satisfies Record<string, Where>;

beforeAll(async () => {
  kit = await bootAdminKit({ collections: [notes, tickets, secrets] });
  ({ admin, editor } = kit.users);

  const seed = [
    { title: "Mine x", category: "x", owner: editor.id, daysAgo: 1 },
    { title: "Mine y", category: "y", owner: editor.id, daysAgo: 5 },
    { title: "Mine old", category: "x", owner: editor.id, daysAgo: 40 },
    { title: "Mine archived", category: "x", owner: editor.id, archived: true, daysAgo: 2 },
    { title: "Theirs x", category: "x", owner: admin.id, daysAgo: 3 },
  ];
  for (const { daysAgo, ...data } of seed) {
    const at = new Date(NOW.getTime() - daysAgo * DAY).toISOString();
    await kit.payload.create({
      collection: "notes",
      data: { ...data, _status: "published", createdAt: at, updatedAt: at } as never,
    });
  }
  const yesterday = new Date(NOW.getTime() - DAY).toISOString();
  await kit.payload.create({
    collection: "notes",
    data: { title: "Draft only", category: "z", owner: editor.id, createdAt: yesterday } as never,
    draft: true,
  });

  for (const topic of ["a", "b", "c"]) {
    await kit.payload.create({ collection: "tickets", data: { topic } as never });
  }
  await kit.payload.create({ collection: "secrets", data: { title: "s" } as never });

  for (const key of ["one", "two"] as const) {
    const created = await kit.payload.create({
      collection: "payload-query-presets",
      user: admin,
      overrideAccess: false,
      data: {
        title: `Builder ${key}`,
        relatedCollection: "notes",
        where: builderWheres[key],
        access: {
          read: { constraint: "everyone" },
          update: { constraint: "onlyMe" },
          delete: { constraint: "onlyMe" },
        },
      } as never,
    });
    const stored = await kit.payload.findByID({
      collection: "payload-query-presets",
      id: created.id,
    });
    presets[key] = { id: created.id, where: stored.where as Where };
  }
});

afterAll(async () => {
  await kit?.teardown();
});

const ids = (docs: Record<string, unknown>[]) => docs.map((doc) => String(doc.id)).sort();

const conditions = (length: number): Where => ({
  and: Array.from({ length }, (_, index) => ({ category: { not_equals: `c${index}` } })),
});

const listViewRows = async (req: PayloadRequest, href: string) => {
  const [path, search = ""] = href.split("?");
  const collection = path?.split("/").pop() ?? "";
  const query = qs.parse(search, { depth: 10 }) as { where?: Where };
  const config = kit.payload.collections[collection]?.config;
  const base = await (config?.admin?.baseFilter ?? config?.admin?.baseListFilter)?.({
    limit: 10,
    page: 0,
    req,
    sort: undefined,
  } as never);
  const { docs } = await kit.payload.find({
    collection,
    where: combineWhereConstraints([query.where, base ?? undefined]),
    draft: true,
    pagination: false,
    overrideAccess: false,
    user: req.user,
    req,
  });
  return ids(docs as Record<string, unknown>[]);
};

const builderAccepts = (href: string) => {
  const { where } = qs.parse(href.split("?")[1] ?? "", { depth: 10 }) as { where?: Where };
  return where === undefined || validateWhereQuery(transformWhereQuery(where));
};

describe("viewer list on real SQLite", () => {
  it("counts the rows it reads and the list view shows, per role", async () => {
    for (const [user, expected] of [
      [editor, 2],
      [admin, 3],
    ] as const) {
      const req = await kit.asUser(user);
      const list = viewerList(req, { collection: "notes", where: { category: { equals: "x" } } });
      const { docs, totalDocs } = await list.rows();
      expect(await list.count()).toBe(expected);
      expect(totalDocs).toBe(expected);
      expect(await listViewRows(req, list.href), list.href).toEqual(ids(docs));
    }
  });

  it("counts the latest draft on a collection with drafts and only published rows with draft: false", async () => {
    const req = await kit.asUser(admin);
    const published = await kit.payload.create({
      collection: "notes",
      data: { title: "Was w", category: "w", owner: admin.id, _status: "published" } as never,
    });
    await kit.payload.update({
      collection: "notes",
      id: published.id,
      data: { category: "v" } as never,
      draft: true,
    });
    const asked = (category: string, draft?: boolean) =>
      viewerList(req, { collection: "notes", where: { category: { equals: category } }, draft });
    expect(await asked("v").count()).toBe(1);
    expect(await asked("w").count()).toBe(0);
    expect(await asked("v", false).count()).toBe(0);
    expect(await asked("w", false).count()).toBe(1);
    await kit.payload.delete({ collection: "notes", id: published.id });
  });

  it("leaves a document that was never published out of every draft: false read and its link", async () => {
    const req = await kit.asUser(admin);
    const add = (category: string, _status: "draft" | "published") =>
      kit.payload.create({
        collection: "notes",
        data: { title: `Release ${category}`, category, owner: admin.id, _status } as never,
        draft: _status === "draft",
      });
    const live = await add("live", "published");
    const never = await add("never", "draft");
    const where: Where = { title: { like: "Release" } };
    const list = viewerList(req, { collection: "notes", where, draft: false });

    expect(await list.count()).toBe(1);
    const { docs, totalDocs } = await list.rows();
    expect([ids(docs), totalDocs]).toEqual([[String(live.id)], 1]);
    expect(await list.capped({})).toHaveLength(1);
    expect(await list.distinct("category", 10)).toEqual(["live"]);
    expect(
      await aggregate(req, { collection: "notes", where, draft: false, groupBy: "category" })
    ).toMatchObject({ total: 1, groups: [{ key: "live", value: 1 }] });
    expect(await listViewRows(req, list.href), list.href).toEqual([String(live.id)]);

    expect(await list.narrow({ draft: true }).count()).toBe(2);
    for (const { id } of [live, never]) {
      await kit.payload.delete({ collection: "notes", id });
    }
  });

  it("asks a collection without drafts for no status", async () => {
    const req = await kit.asUser(admin);
    const list = viewerList(req, { collection: "tickets", draft: false });
    expect(await list.count()).toBe(3);
    expect(list.href).toBe("/admin/collections/tickets?preset=");
  });

  it("adds the base filter once, called with the list view's arguments", async () => {
    const req = await kit.asUser(admin);
    baseFilterCalls.length = 0;
    const find = vi.spyOn(kit.payload, "find");
    const list = viewerList(req, { collection: "notes" });
    await Promise.all([
      list.count(),
      list.rows(),
      list.narrow({ where: { category: { equals: "x" } } }).count(),
    ]);
    expect(baseFilterCalls).toEqual([{ limit: 10, page: 0, req, sort: undefined }]);
    const reads = find.mock.calls.filter(([args]) => args.collection === "notes");
    expect(reads).toHaveLength(3);
    for (const [args] of reads) {
      const where = JSON.stringify(args.where);
      expect(where.split(JSON.stringify(hideArchived)).length - 1).toBe(1);
    }
    find.mockRestore();
    expect(await list.count()).toBe(5);
  });

  it("counts with find on a drafts collection and with count otherwise", async () => {
    const req = await kit.asUser(admin);
    const find = vi.spyOn(kit.payload, "find");
    const count = vi.spyOn(kit.payload, "count");
    expect(await viewerList(req, { collection: "notes" }).count()).toBe(5);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "notes", draft: true, limit: 1, depth: 0 })
    );
    expect(count).not.toHaveBeenCalled();
    find.mockClear();
    expect(await viewerList(req, { collection: "tickets" }).count()).toBe(3);
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "tickets", overrideAccess: false })
    );
    expect(find).not.toHaveBeenCalled();
    find.mockRestore();
    count.mockRestore();
  });

  it("reads a window as [from, to) and narrows by a where or a new window", async () => {
    const req = await kit.asUser(editor);
    const from = new Date(NOW.getTime() - 5 * DAY);
    const to = new Date(NOW.getTime() - DAY);
    const list = viewerList(req, { collection: "notes", window: { field: "createdAt", from, to } });
    expect((await list.rows({ sort: "createdAt" })).docs.map((doc) => doc.title)).toEqual([
      "Mine y",
    ]);
    const wider = list.narrow({ window: { field: "createdAt", from, to: NOW } });
    expect(await wider.count()).toBe(3);
    expect(await wider.narrow({ where: { category: { equals: "x" } } }).count()).toBe(1);
  });

  it("returns undefined from capped above maxRows and every row at it", async () => {
    const req = await kit.asUser(admin);
    const list = viewerList(req, { collection: "tickets" });
    expect(await list.capped({ maxRows: 2 })).toBeUndefined();
    expect(await list.capped({ maxRows: 3, select: { topic: true } })).toHaveLength(3);
  });

  it("reads distinct values as the viewer", async () => {
    const req = await kit.asUser(editor);
    const values = await viewerList(req, { collection: "notes" }).distinct("category", 10);
    expect([...values].sort()).toEqual(["x", "y", "z"]);
  });

  it("links the list with a preset parameter and the where and window it counts", async () => {
    const req = await kit.asUser(admin);
    const draft: Where = { _status: { equals: "draft" } };
    const href = (args: Omit<Parameters<typeof viewerList>[1], "collection">) =>
      decodeURIComponent(viewerList(req, { collection: "notes", ...args }).href);
    const gte = "2026-11-04T00:00:00.000Z";
    const lt = "2026-12-04T00:00:00.000Z";
    expect(href({})).toBe("/admin/collections/notes?preset=");
    expect(href({ savedView: { id: 7, where: draft } })).toBe("/admin/collections/notes?preset=7");
    expect(href({ window: WINDOW })).toBe(
      `/admin/collections/notes?preset=&where[and][0][createdAt][greater_than_equal]=${gte}&where[and][1][createdAt][less_than]=${lt}`
    );
    expect(href({ savedView: { id: 7, where: draft }, window: WINDOW })).toBe(
      `/admin/collections/notes?preset=7&where[and][0][_status][equals]=draft&where[and][1][createdAt][greater_than_equal]=${gte}&where[and][2][createdAt][less_than]=${lt}`
    );
    expect(href({ savedView: { id: 7 }, window: WINDOW })).toBe(
      `/admin/collections/notes?preset=7&where[and][0][createdAt][greater_than_equal]=${gte}&where[and][1][createdAt][less_than]=${lt}`
    );
    expect(href({ where: { category: { equals: "x" } }, window: WINDOW })).toBe(
      `/admin/collections/notes?preset=&where[and][0][category][equals]=x&where[and][1][createdAt][greater_than_equal]=${gte}&where[and][2][createdAt][less_than]=${lt}`
    );
  });

  it("names a condition once when the widget's where repeats its saved view's", async () => {
    const req = await kit.asUser(admin);
    const draft: Where = { _status: { equals: "draft" } };
    const inReview = viewerList(req, { collection: "notes", savedView: { id: 7, where: draft } });
    expect(decodeURIComponent(inReview.narrow({ where: draft }).href)).toBe(
      "/admin/collections/notes?preset=7&where[and][0][_status][equals]=draft"
    );
    const one = viewerList(req, { collection: "notes", savedView: presets.one });
    expect(decodeURIComponent(one.narrow({ where: { category: { equals: "x" } } }).href)).toBe(
      `/admin/collections/notes?preset=${String(presets.one.id)}&where[and][0][category][equals]=x`
    );
  });

  it("links a saved view in the filter builder's shape with the window in every branch", async () => {
    const req = await kit.asUser(admin);
    const gte = "2026-11-04T00:00:00.000Z";
    const lt = "2026-12-04T00:00:00.000Z";
    expect(presets.one.where).toEqual(builderWheres.one);
    expect(presets.two.where).toEqual(builderWheres.two);
    const href = (savedView: { id: string | number; where: Where }, where?: Where) =>
      decodeURIComponent(
        viewerList(req, {
          collection: "notes",
          savedView,
          ...(where ? { where } : {}),
          window: WINDOW,
        }).href
      );
    const one = String(presets.one.id);
    const two = String(presets.two.id);
    expect(href(presets.one)).toBe(
      `/admin/collections/notes?preset=${one}&where[and][0][category][equals]=x&where[and][1][createdAt][greater_than_equal]=${gte}&where[and][2][createdAt][less_than]=${lt}`
    );
    expect(href(presets.two, { title: { not_equals: "Theirs x" } })).toBe(
      `/admin/collections/notes?preset=${two}` +
        `&where[or][0][and][0][category][equals]=x&where[or][0][and][1][title][not_equals]=Theirs x` +
        `&where[or][0][and][2][createdAt][greater_than_equal]=${gte}&where[or][0][and][3][createdAt][less_than]=${lt}` +
        `&where[or][1][and][0][category][equals]=y&where[or][1][and][1][title][like]=Mine&where[or][1][and][2][title][not_equals]=Theirs x` +
        `&where[or][1][and][3][createdAt][greater_than_equal]=${gte}&where[or][1][and][4][createdAt][less_than]=${lt}`
    );
  });

  it("opens to exactly the rows it reads, for every href shape", async () => {
    const emptyItems: Where[] = [{}, { and: [] }, { or: [] }];
    for (const user of [editor, admin]) {
      const req = await kit.asUser(user);
      const lists = [
        viewerList(req, { collection: "notes" }),
        viewerList(req, { collection: "notes", window: WINDOW }),
        viewerList(req, {
          collection: "notes",
          where: { category: { equals: "x" } },
          window: WINDOW,
        }),
        viewerList(req, {
          collection: "notes",
          savedView: { id: 7, where: { category: { in: ["x", "y"] } } },
          window: WINDOW,
        }),
        viewerList(req, { collection: "tickets", where: { topic: { equals: "a" } } }),
        viewerList(req, { collection: "notes", savedView: presets.one, window: WINDOW }),
        viewerList(req, { collection: "notes", savedView: presets.two, window: WINDOW }),
        viewerList(req, {
          collection: "notes",
          savedView: presets.two,
          where: { title: { not_equals: "Theirs x" } },
          window: WINDOW,
        }),
        viewerList(req, {
          collection: "notes",
          where: { or: [{ category: { equals: "y" } }, { and: [{ title: { like: "Theirs" } }] }] },
          window: WINDOW,
        }),
        viewerList(req, {
          collection: "notes",
          where: { title: { like: "Theirs" }, and: [{ category: { equals: "x" } }] },
        }),
        viewerList(req, {
          collection: "notes",
          where: {
            title: { like: "Mine" },
            and: [{ category: { not_equals: "z" } }],
            or: [{ category: { equals: "x" } }, { category: { equals: "y" } }],
          },
        }),
        ...emptyItems.map((empty) =>
          viewerList(req, {
            collection: "notes",
            where: { or: [empty, { category: { equals: "x" } }] },
            window: WINDOW,
          })
        ),
      ];
      for (const list of lists) {
        const { docs } = await list.rows({ limit: 100 });
        expect(await listViewRows(req, list.href), list.href).toEqual(ids(docs));
        expect(builderAccepts(list.href), list.href).toBe(true);
      }
    }
  });

  it("falls back to the preset alone when a branch passes the URL parser's limits", async () => {
    const req = await kit.asUser(admin);
    const wide: Where = {
      or: Array.from({ length: 21 }, (_, index) => ({ category: { equals: `c${index}` } })),
    };
    const list = viewerList(req, {
      collection: "notes",
      savedView: { id: 7, where: wide },
      window: WINDOW,
    });
    expect(list.href).toBe("/admin/collections/notes?preset=7");
    const windowed = (where: Where) =>
      decodeURIComponent(viewerList(req, { collection: "notes", where, window: WINDOW }).href);
    expect(windowed(conditions(18))).toContain("where[and][19]");
    expect(windowed(conditions(19))).toBe("/admin/collections/notes?preset=");
    const branches = (length: number) =>
      decodeURIComponent(
        viewerList(req, {
          collection: "notes",
          savedView: {
            id: 7,
            where: { or: [branch({ title: { equals: "a" } }), conditions(length)] },
          },
          window: WINDOW,
        }).href
      );
    expect(branches(18)).toContain("where[or][1][and][19]");
    expect(branches(19)).toBe("/admin/collections/notes?preset=7");
    const threeWays: Where = {
      and: Array.from({ length: 12 }, (_, index) => ({
        or: ["a", "b", "c"].map((letter) => ({ title: { equals: `${letter}${index}` } })),
      })),
    };
    const started = performance.now();
    expect(viewerList(req, { collection: "notes", where: threeWays, window: WINDOW }).href).toBe(
      "/admin/collections/notes?preset="
    );
    expect(performance.now() - started).toBeLessThan(50);
    let deep: Where = { category: { equals: "x" } };
    for (let level = 0; level < 6; level += 1) {
      deep = { and: [{ or: [deep] }] };
    }
    expect(decodeURIComponent(viewerList(req, { collection: "notes", where: deep }).href)).toBe(
      "/admin/collections/notes?preset=&where[and][0][category][equals]=x"
    );
  });

  it("links a document under the admin route", async () => {
    const req = await kit.asUser(admin);
    expect(viewerList(req, { collection: "notes" }).documentHref("a b")).toBe(
      "/admin/collections/notes/a%20b"
    );
  });

  it("leaves the request's locale as it was after parallel reads", async () => {
    const req = await kit.asUser(editor);
    const locale = req.locale;
    const fallbackLocale = req.fallbackLocale;
    const list = viewerList(req, { collection: "notes" });
    await Promise.all([
      list.count(),
      list.rows(),
      viewerList(req, { collection: "tickets" }).count(),
    ]);
    expect(req.locale).toBe(locale);
    expect(req.fallbackLocale).toBe(fallbackLocale);
  });

  it("lets Payload's 403 through for a collection the viewer cannot read", async () => {
    const req = await kit.asUser(editor);
    await expect(viewerList(req, { collection: "secrets" }).count()).rejects.toMatchObject({
      status: 403,
    });
  });
});
