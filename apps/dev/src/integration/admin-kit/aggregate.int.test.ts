import { aggregate, readRange } from "@focus-reactive/payload-plugin-admin-kit";
import {
  type CollectionConfig,
  createLocalReq,
  type Field,
  type PayloadRequest,
  type TypedUser,
} from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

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
