import { auditLogPlugin } from "@focus-reactive/payload-plugin-audit-log";
import { gate, nobody } from "@focus-reactive/payload-plugin-guard";
import {
  type CollectionConfig,
  getAccessResults,
  type PayloadRequest,
  type TypedUser,
  type Where,
} from "payload";
import { combineWhereConstraints } from "payload/shared";
import * as qs from "qs-esm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { KindContext } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/context";
import {
  breakdown,
  contentHealth,
  heatmap,
  metric,
  photoCard,
  queue,
  rankedList,
  recent,
  recordList,
  stale,
  timeSeries,
} from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/factories";
import { loadBreakdown } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/kinds/breakdown";
import { loadHealth } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/kinds/health";
import { loadHeatmap } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/kinds/heatmap";
import { loadMetric } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/kinds/metric";
import { loadPhoto } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/kinds/photo";
import { loadQueue } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/kinds/queue";
import { loadRanked } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/kinds/ranked";
import { recentItems } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/kinds/recent";
import { loadRecords } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/kinds/records";
import { loadSeries } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/kinds/series";
import { staleItems } from "../../../../../packages/payload-plugin-admin-kit/src/dashboard/kinds/stale";
import { readRange } from "../../../../../packages/payload-plugin-admin-kit/src/data";
import { savedViews } from "../../../../../packages/payload-plugin-admin-kit/src/saved-view";
import type { AdminKitOptions } from "../../../../../packages/payload-plugin-admin-kit/src/types";
import { viewerList } from "../../../../../packages/payload-plugin-admin-kit/src/viewer-list";
import { type AdminKitBoot, bootAdminKit } from "./boot";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

type Role = { role?: string } | null;

const ownerOnly = ({ req }: { req: PayloadRequest }) =>
  (req.user as Role)?.role === "admin"
    ? true
    : req.user
      ? { owner: { equals: req.user.id } }
      : false;

const pages: CollectionConfig = {
  slug: "pages",
  admin: { useAsTitle: "title", baseListFilter: () => ({ archived: { not_equals: true } }) },
  enableQueryPresets: true,
  versions: { drafts: true },
  access: { read: ownerOnly },
  fields: [
    { name: "title", type: "text" },
    {
      name: "status",
      type: "select",
      // On Postgres the default name is also that of Payload's own _status enum.
      enumName: "enum_pages_stage",
      options: [
        { label: "Idea", value: "idea" },
        { label: "Review", value: "review" },
      ],
    },
    { name: "archived", type: "checkbox" },
    { name: "owner", type: "relationship", relationTo: "users" },
    { name: "cover", type: "text" },
  ],
};

const orders: CollectionConfig = {
  slug: "orders",
  fields: [
    { name: "country", type: "text" },
    {
      name: "price",
      type: "group",
      fields: [
        { name: "amount", type: "number" },
        {
          name: "margin",
          type: "number",
          access: { read: ({ req }) => (req.user as Role)?.role === "admin" },
        },
      ],
    },
  ],
};

const tickets: CollectionConfig = {
  slug: "tickets",
  admin: { useAsTitle: "topic" },
  fields: [{ name: "topic", type: "text" }],
};

const options: AdminKitOptions = {
  queues: { review: { collection: "pages", preset: "Pages in review", label: "Review" } },
};

let kit: AdminKitBoot;
let admin: TypedUser;
let editor: TypedUser;
let reviewPreset: string | number;

beforeAll(async () => {
  const isUser = gate(({ req }) => req.user?.collection === "users");
  const auditAccess = { export: isUser };
  kit = await bootAdminKit({
    collections: [pages, tickets, orders],
    plugins: [auditLogPlugin({ access: auditAccess })],
    adminKit: options,
    policy: {
      collections: {
        "audit-events": { create: nobody, read: isUser, update: nobody, delete: nobody },
      },
      plugins: { "audit-log": auditAccess },
    },
  });
  ({ admin, editor } = kit.users);

  const seed = [
    { title: "E idea", status: "idea", owner: editor.id, days: 1 },
    { title: "E review", status: "review", owner: editor.id, days: 2 },
    { title: "E old review", status: "review", owner: editor.id, days: 45 },
    { title: "E archived", status: "review", owner: editor.id, archived: true, days: 3 },
    { title: "A review", status: "review", owner: admin.id, days: 4 },
    { title: "A idea", status: "idea", owner: admin.id, days: 5 },
  ];
  for (const { days, ...data } of seed) {
    await kit.payload.create({
      collection: "pages",
      data: { ...data, _status: "published", createdAt: ago(days), updatedAt: ago(days) } as never,
    });
  }
  for (const topic of ["a", "b"]) {
    await kit.payload.create({ collection: "tickets", data: { topic } as never });
  }
  const preset = await kit.payload.create({
    collection: "payload-query-presets",
    user: admin,
    data: {
      title: "Pages in review",
      relatedCollection: "pages",
      where: { status: { equals: "review" } },
      access: {
        read: { constraint: "everyone" },
        update: { constraint: "onlyMe" },
        delete: { constraint: "onlyMe" },
      },
    } as never,
  });
  reviewPreset = preset.id;
});

afterAll(async () => {
  await kit?.teardown();
});

const contextFor = async (user: TypedUser): Promise<KindContext> => {
  const req = await kit.asUser(user);
  return {
    req,
    permissions: await getAccessResults({ req }),
    range: readRange(req, { ranges: [30], defaultRange: 30 }),
    options,
    roles: [],
    key: "widget",
    lists: { open: (args) => viewerList(req, args), savedViews: savedViews(req) },
  };
};

const listViewCount = async (req: PayloadRequest, href: string) => {
  const [path = "", search = ""] = href.split("?");
  const collection = path.split("/").pop() ?? "";
  const query = qs.parse(search, { depth: 10 }) as { where?: Where; preset?: string };
  let where = query.where;
  if (!where && query.preset) {
    const preset = await kit.payload.findByID({
      collection: "payload-query-presets",
      id: query.preset,
      depth: 0,
    });
    where = (preset as { where?: Where }).where;
  }
  const config = kit.payload.collections[collection]?.config;
  const base = await (config?.admin?.baseFilter ?? config?.admin?.baseListFilter)?.({
    limit: 10,
    page: 0,
    req,
    sort: undefined,
  } as never);
  const { totalDocs } = await kit.payload.find({
    collection,
    where: combineWhereConstraints([where, base ?? undefined]),
    draft: true,
    limit: 1,
    overrideAccess: false,
    user: req.user,
    req,
  });
  return totalDocs;
};

const ready = <M>(state: { state: string; model?: M }): M => {
  expect(state.state).toBe("ready");
  return state.model as M;
};

describe("every kind's numbers match the list its link opens", () => {
  for (const [name, user] of [
    ["editor", () => editor],
    ["admin", () => admin],
  ] as const) {
    it(`for the ${name}`, async () => {
      const ctx = await contextFor(user());
      const opens = async (count: number, href: string | undefined) => {
        expect(href).toBeDefined();
        expect(await listViewCount(ctx.req, href ?? "")).toBe(count);
      };

      const dated = metric({ label: "New", collection: "pages", date: "createdAt", link: "list" });
      const metricModel = ready(await loadMetric(ctx, dated));
      await opens(metricModel.value, metricModel.href);

      const inReview = metric({
        label: "In review",
        collection: "pages",
        date: "createdAt",
        where: { status: { equals: "review" } },
        link: { preset: "Pages in review" },
      });
      const reviewModel = ready(await loadMetric(ctx, inReview));
      expect(reviewModel.href).toContain(`preset=${String(reviewPreset)}&where`);
      await opens(reviewModel.value, reviewModel.href);

      const series = ready(
        await loadSeries(
          ctx,
          timeSeries({
            label: "Pages",
            collection: "pages",
            date: "createdAt",
            where: { status: { equals: "idea" } },
          })
        )
      );
      await opens(series.total, series.href);

      const groups = ready(
        await loadBreakdown(
          ctx,
          breakdown({ label: "Status", collection: "pages", date: "createdAt", groupBy: "status" })
        )
      );
      for (const group of groups.groups) {
        await opens(group.value, group.href);
      }

      const ranked = ready(
        await loadRanked(
          ctx,
          rankedList({ label: "Status", collection: "pages", date: "createdAt", groupBy: "status" })
        )
      );
      for (const row of ranked.rows) {
        await opens(row.value, row.href);
      }

      const records = ready(
        await loadRecords(
          ctx,
          recordList({
            label: "Latest",
            collection: "pages",
            date: "createdAt",
            sort: "-createdAt",
            row: { title: "title" },
          })
        )
      );
      await opens(records.total ?? 0, records.href);

      const health = ready(
        await loadHealth(
          ctx,
          contentHealth({
            label: "Health",
            checks: [
              { label: "Reviews", collection: "pages", where: { status: { equals: "review" } } },
            ],
          })
        )
      );
      for (const check of health.checks) {
        await opens(check.count, check.href);
      }

      const waiting = ready(await loadQueue(ctx, queue({ label: "Review", queue: "review" })));
      await opens(waiting.total ?? 0, waiting.href);
      expect(waiting.href).toContain(`preset=${String(reviewPreset)}`);
    });
  }

  it("for a widget with draft: false, its preset link and queue included", async () => {
    const add = (_status: "draft" | "published") =>
      kit.payload.create({
        collection: "pages",
        data: { title: `P ${_status}`, status: "review", owner: editor.id, _status } as never,
        draft: _status === "draft",
      });
    const never = await add("draft");
    const ctx = await contextFor(editor);
    const inReview = {
      label: "Live in review",
      collection: "pages",
      where: { status: { equals: "review" } },
      draft: false,
    };

    for (const link of ["list", { preset: "Pages in review" }] as const) {
      const model = ready(await loadMetric(ctx, metric({ ...inReview, link })));
      expect(model.value).toBe(2);
      expect(await listViewCount(ctx.req, model.href ?? ""), model.href).toBe(2);
    }
    const waiting = ready(
      await loadQueue(ctx, queue({ label: "Review", queue: "review", draft: false }))
    );
    expect(waiting.total).toBe(2);
    expect(await listViewCount(ctx.req, waiting.href ?? ""), waiting.href).toBe(2);

    await kit.payload.delete({ collection: "pages", id: never.id });
  });

  it("reads the heatmap and the photo card as the viewer", async () => {
    const ctx = await contextFor(editor);
    const cells = ready(
      await loadHeatmap(ctx, heatmap({ label: "When", collection: "pages", date: "createdAt" }))
    );
    expect(cells.cells.flat().reduce((sum, value) => sum + value, 0)).toBe(2);
    const photo = ready(
      await loadPhoto(
        ctx,
        photoCard({ label: "Latest", collection: "pages", sort: "-createdAt", image: "cover" })
      )
    );
    expect(photo.title).toBe("E idea");
  });
});

describe("a sum over a field the viewer cannot read", () => {
  const spec = { label: "Margin", collection: "orders", date: "createdAt", sum: "price.margin" };
  const kinds = {
    metric: (ctx: KindContext) => loadMetric(ctx, metric(spec)),
    timeSeries: (ctx: KindContext) => loadSeries(ctx, timeSeries(spec)),
    breakdown: (ctx: KindContext) => loadBreakdown(ctx, breakdown({ ...spec, groupBy: "country" })),
    rankedList: (ctx: KindContext) => loadRanked(ctx, rankedList({ ...spec, groupBy: "country" })),
  };

  beforeAll(async () => {
    for (const margin of [20, 30]) {
      await kit.payload.create({
        collection: "orders",
        data: { country: "ES", price: { amount: 100, margin } } as never,
      });
    }
  });

  it("shows no access instead of 0, and names the widget", async () => {
    const ctx = await contextFor(editor);
    for (const [kind, load] of Object.entries(kinds)) {
      expect(await load(ctx), kind).toEqual({ state: "no-access", label: "Margin" });
    }
    const amount = metric({ ...spec, label: "Revenue", sum: "price.amount" });
    expect(ready(await loadMetric(ctx, amount)).value).toBe(200);
  });

  it("adds the field up for a viewer who can read it", async () => {
    const ctx = await contextFor(admin);
    expect(ready(await loadMetric(ctx, metric(spec))).value).toBe(50);
    expect(ready(await kinds.breakdown(ctx)).groups).toMatchObject([{ key: "ES", value: 50 }]);
  });
});

const titles = (rows: { title: string }[]) => rows.map((row) => row.title);

describe("the draft rule", () => {
  it("shows the latest draft in stale, recent and queue rows unless the spec asks for published", async () => {
    const page = await kit.payload.create({
      collection: "pages",
      data: {
        title: "Live title",
        status: "review",
        owner: editor.id,
        _status: "published",
        createdAt: ago(100),
        updatedAt: ago(100),
      } as never,
    });
    await kit.payload.update({
      collection: "pages",
      id: page.id,
      data: { title: "Draft title" } as never,
      draft: true,
    });
    const ctx = await contextFor(editor);

    const old = stale({ label: "Stale", collections: ["pages"], days: 0 });
    expect(titles((await staleItems(ctx, old)).items)).toContain("Draft title");
    expect(titles((await staleItems(ctx, { ...old, draft: false })).items)).toContain("Live title");

    const withoutAudit = {
      ...ctx,
      permissions: {
        ...ctx.permissions,
        collections: { pages: ctx.permissions?.collections?.pages },
      },
    } as KindContext;
    const latest = recent({ label: "Recent", collections: ["pages"], limit: 20 });
    expect(titles(await recentItems(withoutAudit, latest))).toContain("Draft title");
    expect(titles(await recentItems(withoutAudit, { ...latest, draft: false }))).toContain(
      "Live title"
    );

    const review = queue({ label: "Review", queue: "review", limit: 20 });
    expect(titles(ready(await loadQueue(ctx, review)).rows)).toContain("Draft title");
    expect(titles(ready(await loadQueue(ctx, { ...review, draft: false })).rows)).toContain(
      "Live title"
    );
    await kit.payload.delete({ collection: "pages", id: page.id });
  });

  it("tells a live page with unpublished changes from a draft that was never or is no longer live", async () => {
    const { payload } = kit;
    const add = (title: string, _status: "draft" | "published") =>
      payload.create({
        collection: "pages",
        data: { title, _status, status: "idea", owner: editor.id } as never,
        draft: _status === "draft",
      });
    const edited = await add("S edited", "published");
    await payload.update({
      collection: "pages",
      id: edited.id,
      data: { title: "S edited again" } as never,
      draft: true,
    });
    const withdrawn = await add("S withdrawn", "published");
    await payload.update({
      collection: "pages",
      id: withdrawn.id,
      data: { _status: "draft" } as never,
    });
    const restored = await payload.create({
      collection: "pages",
      data: {
        title: "S archived",
        _status: "published",
        archived: true,
        owner: editor.id,
      } as never,
    });
    await payload.update({
      collection: "pages",
      id: restored.id,
      data: { title: "S restored", archived: false } as never,
      draft: true,
    });
    const created = [
      edited,
      withdrawn,
      restored,
      await add("S live", "published"),
      await add("S new", "draft"),
    ];

    const spec = recordList({
      label: "Pages",
      collection: "pages",
      where: { title: { like: "S " } },
      sort: "title",
      row: { title: "title", status: "_status" },
    });
    const { rows } = ready(await loadRecords(await contextFor(editor), spec));
    expect(rows.map(({ title, status }) => [title, status?.label])).toEqual([
      ["S edited again", "Unpublished changes"],
      ["S live", "Published"],
      ["S new", "Draft"],
      ["S restored", "Unpublished changes"],
      ["S withdrawn", "Draft"],
    ]);

    for (const { id } of created) {
      await payload.delete({ collection: "pages", id });
    }
  });
});

describe("recent activity through the audit log", () => {
  const latest = recent({ label: "Recent", collections: ["pages", "tickets"] });

  it("reads the newest event per document the viewer can read", async () => {
    const mine = await kit.payload.create({
      collection: "pages",
      data: { title: "Audit mine", owner: editor.id, _status: "published" } as never,
    });
    const theirs = await kit.payload.create({
      collection: "pages",
      data: { title: "Audit theirs", owner: admin.id, _status: "published" } as never,
    });
    await kit.payload.update({
      collection: "pages",
      id: mine.id,
      data: { title: "Audit mine again", _status: "published" } as never,
    });

    const items = await recentItems(await contextFor(editor), latest);
    const keys = items.map((item) => item.href);
    expect(keys.filter((href) => href.endsWith(`/pages/${String(mine.id)}`))).toHaveLength(1);
    expect(keys.some((href) => href.endsWith(`/pages/${String(theirs.id)}`))).toBe(false);

    const all = await recentItems(await contextFor(admin), latest);
    expect(all.some((item) => item.href.endsWith(`/pages/${String(theirs.id)}`))).toBe(true);
  });

  it("shows the documents as the collection's list does, with the widget's draft rule", async () => {
    const { payload } = kit;
    const add = (data: Record<string, unknown>) =>
      payload.create({
        collection: "pages",
        data: { owner: editor.id, _status: "published", ...data } as never,
      });
    const edited = await add({ title: "R live" });
    await payload.update({
      collection: "pages",
      id: edited.id,
      data: { title: "R draft" } as never,
      draft: true,
    });
    const fresh = await payload.create({
      collection: "pages",
      data: { title: "R never live", owner: editor.id, _status: "draft" } as never,
      draft: true,
    });
    const archived = await add({ title: "R archived", archived: true });

    const ctx = await contextFor(editor);
    const shown = async (spec: typeof latest) =>
      titles(await recentItems(ctx, { ...spec, limit: 20 })).filter((title) =>
        title.startsWith("R ")
      );
    expect(await shown(latest)).toEqual(["R never live", "R draft"]);
    expect(await shown({ ...latest, draft: false })).toEqual(["R live"]);

    for (const { id } of [edited, fresh, archived]) {
      await payload.delete({ collection: "pages", id });
    }
  });

  it("keeps reading past events the viewer cannot read", async () => {
    const hidden = await kit.payload.create({
      collection: "pages",
      data: { title: "Busy", owner: admin.id, _status: "published" } as never,
    });
    for (let index = 0; index < 55; index += 1) {
      await kit.payload.update({
        collection: "pages",
        id: hidden.id,
        data: { title: `Busy ${index}`, _status: "published" } as never,
      });
    }
    const items = await recentItems(await contextFor(editor), { ...latest, limit: 1 });
    expect(items).toHaveLength(1);
    expect(items[0]?.href).not.toContain(`/pages/${String(hidden.id)}`);
  });

  it("stops after five reads when the viewer can read none of the events", async () => {
    const auditSlug = (kit.payload.config.custom?.auditLog as { slug?: string } | undefined)?.slug;
    const find = kit.payload.find.bind(kit.payload);
    const auditReads: unknown[] = [];
    const spy = vi.spyOn(kit.payload, "find").mockImplementation((async (args: {
      collection: string;
      page?: number;
    }) => {
      if (args.collection !== auditSlug) {
        return find(args as never);
      }
      auditReads.push(args.page);
      const docs = Array.from({ length: 50 }, (_, index) => ({
        id: `${String(args.page)}-${String(index)}`,
        occurredAt: ago(1),
        target: { kind: "collection", slug: "pages", docId: "999999" },
      }));
      return { docs, totalDocs: docs.length };
    }) as never);
    try {
      expect(await recentItems(await contextFor(editor), latest)).toEqual([]);
      expect(auditReads).toEqual([1, 2, 3, 4, 5]);
    } finally {
      spy.mockRestore();
    }
  });
});
