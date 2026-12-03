import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { adminKitPlugin, aggregate, readRange } from "@focus-reactive/payload-plugin-admin-kit";
import {
  buildConfig,
  createLocalReq,
  getPayload,
  type Payload,
  type PayloadRequest,
  type TypedUser,
} from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createTestDatabase } from "../../lib/database/resolveAdapter";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-02T12:00:00Z");

let payload: Payload;
let cleanup: () => Promise<void>;
let admin: TypedUser;
let editor: TypedUser;

const asUser = async (user: TypedUser, query = "") => {
  const req = await createLocalReq({ user }, payload);
  const searchParams = new URLSearchParams(query);
  return Object.assign(req, {
    searchParams,
    query: Object.fromEntries(searchParams),
  }) as PayloadRequest;
};

const search = async (user: TypedUser | null, q: string) => {
  const endpoint = payload.config.endpoints.find(
    (entry) => entry.path === "/admin-kit/search" && entry.method === "get"
  );
  if (!endpoint) {
    throw new Error("the kit registered no search endpoint");
  }
  const req = user
    ? await asUser(user, `q=${encodeURIComponent(q)}`)
    : ({ payload, user: null, searchParams: new URLSearchParams({ q }) } as PayloadRequest);
  const response = await endpoint.handler(req);
  return {
    status: response.status,
    body: (await response.json()) as { groups: { group: string; items: { title: string }[] }[] },
  };
};

beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), "admin-kit-int-"));
  const { db, drop } = createTestDatabase(join(dir, "test.db"));
  const config = await buildConfig({
    secret: "admin-kit-integration-secret",
    db,
    admin: { user: "users" },
    collections: [
      {
        slug: "users",
        auth: true,
        fields: [{ name: "role", type: "select", options: ["admin", "editor"] }],
      },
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
          {
            name: "topic",
            type: "select",
            options: [
              { label: "Billing", value: "billing" },
              { label: "Shipping", value: "shipping" },
            ],
          },
          { name: "owner", type: "relationship", relationTo: "users" },
        ],
      },
      {
        slug: "tickets",
        fields: [
          {
            name: "topic",
            type: "select",
            options: [
              { label: "Billing", value: "billing" },
              { label: "Shipping", value: "shipping" },
            ],
          },
          { name: "country", type: "text" },
        ],
      },
      {
        slug: "secrets",
        admin: { useAsTitle: "title" },
        access: { read: ({ req }) => (req.user as { role?: string } | null)?.role === "admin" },
        fields: [{ name: "title", type: "text", required: true }],
      },
    ],
    plugins: [
      adminKitPlugin({
        roles: (user) => [String((user as { role?: string } | null)?.role ?? "")],
        search: {
          sources: [
            { collection: "notes", fields: ["title"] },
            { collection: "secrets", fields: ["title"] },
          ],
        },
      }),
    ],
  });
  payload = await getPayload({ config, key: `admin-kit-${Date.now()}` });
  cleanup = async () => {
    await drop?.(payload);
    await payload.destroy?.();
    rmSync(dir, { recursive: true, force: true });
  };

  const create = (data: Record<string, unknown>) =>
    payload.create({ collection: "users", data: { password: "password123", ...data } as never });
  admin = {
    ...(await create({ email: "admin@kit.test", role: "admin" })),
    collection: "users",
  } as TypedUser;
  editor = {
    ...(await create({ email: "editor@kit.test", role: "editor" })),
    collection: "users",
  } as TypedUser;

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
  await payload.create({ collection: "secrets", data: { title: "Acme margin" } as never });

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
  await cleanup?.();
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
    return result.groups
      ?.map(({ label, value }) => [label, value])
      .sort(([a], [b]) => String(a).localeCompare(String(b)));
  };

  it("counts select documents with no option under Other, as rows mode does", async () => {
    expect(await groups("topic", 0)).toEqual([
      ["Billing", 2],
      ["Other", 1],
      ["Shipping", 1],
    ]);
    expect(await groups("topic", 0)).toEqual(await groups("topic"));
  });

  it("counts distinct-value documents with no value under Other, with no null group", async () => {
    const counted = await groups("country", 0);
    expect(counted).toEqual([
      ["DE", 1],
      ["FR", 1],
      ["Other", 2],
    ]);
    expect(counted).toEqual(await groups("country"));
  });
});

describe("search endpoint on real SQLite", () => {
  it("returns only the groups and rows the viewer can read", async () => {
    const { status, body } = await search(editor, "acme");
    expect(status).toBe(200);
    expect(body.groups.map((group) => group.group)).toEqual(["notes"]);
    expect(body.groups[0]?.items.map((item) => item.title).sort()).toEqual([
      "Acme invoice",
      "Acme old invoice",
      "Acme parcel",
    ]);
  });

  it("gives an admin every readable group", async () => {
    const { body } = await search(admin, "acme");
    expect(body.groups.map((group) => group.group).sort()).toEqual(["notes", "secrets"]);
    expect(body.groups.find((group) => group.group === "notes")?.items).toHaveLength(5);
  });

  it("refuses a request without a user", async () => {
    const { status } = await search(null, "acme");
    expect(status).toBe(401);
  });
});
