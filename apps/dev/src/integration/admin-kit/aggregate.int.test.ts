import {
  AggregateLimitError,
  aggregate,
  readRange,
  viewerList,
} from "@focus-reactive/payload-plugin-admin-kit";
import {
  type CollectionConfig,
  createLocalReq,
  type Field,
  type PayloadRequest,
  type TypedUser,
} from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { type AdminKitBoot, bootAdminKit } from "./boot";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-02T12:00:00Z");

const topic: Field = {
  name: "topic",
  type: "select",
  options: [
    { label: "Billing", value: "billing" },
    { label: "Shipping", value: "shipping" },
  ],
};

const collections: CollectionConfig[] = [
  {
    slug: "notes",
    admin: { useAsTitle: "title" },
    access: {
      read: ({ req }) =>
        (req.user as { role?: string } | null)?.role === "admin"
          ? true
          : req.user
            ? { owner: { equals: req.user.id } }
            : false,
    },
    fields: [
      { name: "title", type: "text", required: true },
      topic,
      { name: "owner", type: "relationship", relationTo: "users" },
    ],
  },
  { slug: "tickets", fields: [topic, { name: "country", type: "text" }] },
  {
    slug: "drafted",
    admin: { baseListFilter: () => ({ archived: { not_equals: true } }) },
    versions: { drafts: true },
    access: {
      read: ({ req }) =>
        (req.user as { role?: string } | null)?.role === "admin"
          ? true
          : req.user
            ? { owner: { equals: req.user.id } }
            : false,
    },
    fields: [
      { name: "category", type: "text" },
      { name: "tags", type: "text", hasMany: true },
      { name: "archived", type: "checkbox" },
      { name: "owner", type: "relationship", relationTo: "users" },
    ],
  },
  { slug: "parity", versions: { drafts: true }, fields: [{ name: "category", type: "text" }] },
  { slug: "spread", fields: [{ name: "kind", type: "text" }] },
];

let kit: AdminKitBoot;
let admin: TypedUser;
let editor: TypedUser;

const asUser = (user: TypedUser) => kit.asUser(user);

beforeAll(async () => {
  kit = await bootAdminKit({ collections });
  ({ admin, editor } = kit.users);
  const { payload } = kit;

  const notes = [
    { title: "Acme invoice", topic: "billing", owner: editor.id, daysAgo: 1 },
    { title: "Acme parcel", topic: "shipping", owner: editor.id, daysAgo: 2 },
    { title: "Acme refund", topic: "billing", owner: admin.id, daysAgo: 3 },
    { title: "Acme late box", topic: "shipping", owner: admin.id, daysAgo: 4 },
    { title: "Acme old invoice", topic: "billing", owner: editor.id, daysAgo: 10 },
  ];
  for (const { daysAgo, ...data } of notes) {
    const doc = await payload.create({ collection: "notes", data: data as never });
    const at = new Date(NOW.getTime() - daysAgo * DAY).toISOString();
    await payload.db.updateOne({
      collection: "notes",
      id: doc.id,
      data: { createdAt: at, updatedAt: at },
      req: await createLocalReq({}, payload),
    });
  }

  const tickets = [
    { topic: "billing", country: "DE" },
    { topic: "shipping", country: "FR" },
    { topic: "billing" },
    {},
  ];
  for (const data of tickets) {
    await payload.create({ collection: "tickets", data: data as never });
  }

  const published = await payload.create({
    collection: "drafted",
    data: { category: "before", owner: editor.id, _status: "published" } as never,
  });
  await payload.update({
    collection: "drafted",
    id: published.id,
    data: { category: "after", tags: ["x"] } as never,
    draft: true,
  });
  for (const data of [
    { category: "archived", owner: editor.id, archived: true },
    { category: "theirs", owner: admin.id, tags: ["a", "b"] },
  ]) {
    await payload.create({
      collection: "drafted",
      data: { ...data, _status: "published" } as never,
    });
  }
  for (const category of ["c2", "c0", undefined, "c1", "c0"]) {
    await payload.create({
      collection: "parity",
      data: { ...(category ? { category } : {}), _status: "published" } as never,
    });
  }
  for (const kind of [...Array.from({ length: 26 }, (_, index) => `k${index}`), null, null]) {
    await payload.create({ collection: "spread", data: (kind ? { kind } : {}) as never });
  }
});

afterAll(async () => {
  await kit?.teardown();
});

describe("aggregate on real SQLite", () => {
  const range = (req: PayloadRequest) => readRange(req, { ranges: [7, 30], defaultRange: 7 }, NOW);

  it("counts only the rows an editor's Where access lets them read", async () => {
    const req = await asUser(editor);
    const result = await aggregate(req, {
      collection: "notes",
      date: "createdAt",
      range: range(req),
      groupBy: "topic",
      compare: true,
    });
    expect(result.total).toBe(2);
    expect(result.previousTotal).toBe(1);
    expect(result.groups?.map(({ label, value }) => [label, value])).toEqual(
      expect.arrayContaining([
        ["Billing", 1],
        ["Shipping", 1],
      ])
    );
  });

  it("counts every row for an admin, in day buckets", async () => {
    const req = await asUser(admin);
    const result = await aggregate(req, {
      collection: "notes",
      date: "createdAt",
      range: range(req),
      bucket: "day",
    });
    expect(result.total).toBe(4);
    expect(result.buckets).toHaveLength(7);
    expect(result.buckets?.reduce((sum, bucket) => sum + bucket.value, 0)).toBe(4);
  });
});

describe("aggregate over the row cap on real SQLite", () => {
  const groups = async (groupBy: string, maxRows?: number) => {
    const result = await aggregate(await asUser(admin), {
      collection: "tickets",
      groupBy,
      maxRows,
    });
    return {
      named: result.groups
        ?.map(({ label, value }) => [label, value])
        .sort(([a], [b]) => String(a).localeCompare(String(b))),
      other: result.other,
    };
  };

  it("counts select documents with no option under Other, as rows mode does", async () => {
    expect(await groups("topic", 0)).toEqual({
      named: [
        ["Billing", 2],
        ["Shipping", 1],
      ],
      other: { label: "Other", value: 1 },
    });
    expect(await groups("topic", 0)).toEqual(await groups("topic"));
  });

  it("counts distinct-value documents with no value under Other, with no null group", async () => {
    const counted = await groups("country", 0);
    expect(counted).toEqual({
      named: [
        ["DE", 1],
        ["FR", 1],
      ],
      other: { label: "Other", value: 2 },
    });
    expect(counted).toEqual(await groups("country"));
  });
});

describe("grouping a drafts collection over the row cap on real SQLite", () => {
  it("reads distinct values from the latest drafts the viewer's list shows", async () => {
    const list = viewerList(await asUser(editor), { collection: "drafted" });
    const { docs } = await list.rows();
    expect(docs.map((doc) => doc.category)).toEqual(["after"]);
    expect(await list.distinct("category", 10)).toEqual(["after"]);
  });

  it("puts every counted document in a named group or in Other", async () => {
    const result = await aggregate(await asUser(editor), {
      collection: "drafted",
      groupBy: "category",
      maxRows: 0,
    });
    expect(result.total).toBe(1);
    expect(result.groups?.map(({ key, value }) => [key, value])).toEqual([["after", 1]]);
    const grouped = (result.groups ?? []).reduce((sum, group) => sum + group.value, 0);
    expect(grouped + (result.other?.value ?? 0)).toBe(result.total);
  });

  it("passes draft: false through to read the published values", async () => {
    const result = await aggregate(await asUser(editor), {
      collection: "drafted",
      groupBy: "category",
      draft: false,
    });
    expect(result.groups?.map(({ key, value }) => [key, value])).toEqual([["before", 1]]);
  });

  const overTheCap = (req: PayloadRequest) => {
    const find = req.payload.find.bind(req.payload);
    return vi.spyOn(req.payload, "find").mockImplementation((async (args: {
      collection: string;
      limit?: number;
      pagination?: boolean;
    }) => {
      if (args.collection !== "drafted" || args.pagination !== false) {
        return find(args as never);
      }
      const docs = Array.from({ length: args.limit ?? 0 }, (_, index) => ({
        id: index,
        category: `c${String(index)}`,
      }));
      return { docs, totalDocs: docs.length };
    }) as never);
  };

  it("falls back to the published values above the row cap, counting the rest as Other", async () => {
    const req = await asUser(editor);
    const spy = overTheCap(req);
    try {
      expect(await viewerList(req, { collection: "drafted" }).distinct("category", 10)).toEqual([
        "before",
      ]);
      const result = await aggregate(req, {
        collection: "drafted",
        groupBy: "category",
        maxRows: 0,
      });
      expect(result.total).toBe(1);
      expect(result.groups?.map(({ key, value }) => [key, value])).toEqual([["before", 0]]);
      expect(result.other?.value).toBe(1);
      await expect(
        aggregate(req, { collection: "drafted", groupBy: "category", countBy: "row", maxRows: 0 })
      ).rejects.toBeInstanceOf(AggregateLimitError);
    } finally {
      spy.mockRestore();
    }
  });

  it("counts a document whose values only a draft has in Other on a hasMany field", async () => {
    const req = await asUser(admin);
    const spy = overTheCap(req);
    try {
      const result = await aggregate(req, { collection: "drafted", groupBy: "tags", maxRows: 0 });
      expect(result.total).toBe(2);
      expect(result.groups?.map(({ key, value }) => [key, value])).toEqual([
        ["a", 1],
        ["b", 1],
      ]);
      expect(result.other?.value).toBe(1);
      const grouped = (result.groups ?? []).reduce((sum, group) => sum + group.value, 0);
      expect(grouped + (result.other?.value ?? 0)).toBeGreaterThanOrEqual(result.total);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("the 25-value limit on real SQLite", () => {
  it("counts only the values, not documents with none", async () => {
    const req = await asUser(admin);
    await expect(
      aggregate(req, { collection: "spread", groupBy: "kind", maxRows: 0 })
    ).rejects.toBeInstanceOf(AggregateLimitError);
    const result = await aggregate(req, {
      collection: "spread",
      groupBy: "kind",
      where: { kind: { not_equals: "k25" } },
      maxRows: 0,
    });
    expect(result.groups).toHaveLength(25);
    expect(result.other?.value).toBe(2);
  });
});

describe("distinct with and without drafts on real SQLite", () => {
  it("returns the same values, nulls, order and limit", async () => {
    const req = await asUser(admin);
    const read = (draft: boolean, limit: number) =>
      viewerList(req, { collection: "parity", draft }).distinct("category", limit);
    const published = await read(false, 10);
    expect(published).toHaveLength(4);
    expect(published).toContain(null);
    expect(await read(true, 10)).toEqual(published);
    expect(await read(true, 2)).toEqual(await read(false, 2));
  });
});
