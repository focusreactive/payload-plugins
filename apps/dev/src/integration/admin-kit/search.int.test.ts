import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { createLocalReq, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { type AdminKitBoot, bootAdminKit } from "./boot";

type Item = { id: string; title: string; subtitle?: string; href: string; image?: unknown };
type Body = { groups: { group: string; label: string; items: Item[] }[] };

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64"
);

const uploads = mkdtempSync(join(tmpdir(), "admin-kit-search-media-"));
const failing = { products: false };

let kit: AdminKitBoot;
let customer: TypedUser;

const isAdmin = ({ req }: { req: PayloadRequest }) =>
  (req.user as { role?: string } | null)?.role === "admin";

const search = async (user: TypedUser | null, q: string) => {
  const endpoint = kit.payload.config.endpoints.find(
    (entry) => entry.path === "/admin-kit/search" && entry.method === "get"
  );
  if (!endpoint) {
    throw new Error("the kit registered no search endpoint");
  }
  const req = user
    ? await kit.asUser(user, { q })
    : Object.assign(await createLocalReq({}, kit.payload), {
        searchParams: new URLSearchParams({ q }),
      });
  const response = await endpoint.handler(req);
  return { status: response.status, body: (await response.json()) as Body };
};

const titles = (body: Body, group: string) =>
  body.groups
    .find((entry) => entry.group === group)
    ?.items.map((item) => item.title)
    .sort();

const create = (collection: string, data: Record<string, unknown>) =>
  kit.payload.create({ collection: collection as never, data: data as never });

beforeAll(async () => {
  kit = await bootAdminKit({
    collections: [
      { slug: "customers", auth: true, fields: [] },
      {
        slug: "media",
        upload: { staticDir: uploads, adminThumbnail: ({ doc }) => `/admin-thumb/${doc.filename}` },
        access: { read: () => true },
        fields: [{ name: "alt", type: "text" }],
      },
      {
        slug: "quoteRequests",
        labels: { singular: "Quote request", plural: "Quote requests" },
        admin: { useAsTitle: "company" },
        access: { read: (args) => isAdmin(args) || { hidden: { not_equals: true } } },
        fields: [
          { name: "company", type: "text" },
          { name: "fullName", type: "text" },
          { name: "email", type: "text" },
          { name: "internal", type: "text" },
          { name: "hidden", type: "checkbox" },
        ],
      },
      {
        slug: "products",
        admin: { useAsTitle: "name" },
        access: { read: () => true },
        hooks: {
          beforeOperation: [
            ({ operation }) => {
              if (failing.products && operation === "read") {
                throw new Error("database is down");
              }
            },
          ],
        },
        fields: [
          { name: "name", type: "text" },
          { name: "category", type: "text" },
          {
            name: "stageImage",
            type: "group",
            fields: [{ name: "image", type: "upload", relationTo: "media" }],
          },
        ],
      },
      {
        slug: "secrets",
        admin: { useAsTitle: "title" },
        access: { read: isAdmin },
        fields: [{ name: "title", type: "text" }],
      },
    ],
    adminKit: {
      search: {
        sources: [
          {
            collection: "quoteRequests",
            fields: ["company", "fullName", "email"],
            subtitle: "email",
            limit: 50,
          },
          {
            collection: "products",
            fields: ["name"],
            subtitle: "category",
            image: "stageImage.image",
            roles: ["admin"],
          },
          { collection: "secrets", fields: ["title"] },
          { collection: "missing", fields: ["title"] },
        ],
      },
    },
  });

  customer = {
    ...(await kit.payload.create({
      collection: "customers" as never,
      data: { email: "customer@kit.test", password: "password123" } as never,
    })),
    collection: "customers",
  } as TypedUser;

  const image = await kit.payload.create({
    collection: "media" as never,
    data: { alt: "Meridian 2 front" } as never,
    file: { data: PNG, mimetype: "image/png", name: "m2.png", size: PNG.length },
  });

  await create("quoteRequests", { company: "Meridian Cafe", email: "cafe@example.com" });
  await create("quoteRequests", { company: "Holt & Co", fullName: "Ana Meridian" });
  await create("quoteRequests", { company: "Vale Roasters", email: "orders@meridian.test" });
  await create("quoteRequests", { company: "Quiet Ltd", internal: "meridian" });
  await create("quoteRequests", { company: "Meridian Hidden", hidden: true });
  await create("products", {
    name: "Meridian 2",
    category: "Espresso machines",
    stageImage: { image: image.id },
  });
  await create("secrets", { title: "Meridian margin" });
}, 120_000);

afterEach(() => {
  failing.products = false;
  vi.restoreAllMocks();
});

afterAll(async () => {
  await kit?.teardown();
  rmSync(uploads, { recursive: true, force: true });
});

describe("search endpoint on real SQLite", () => {
  it("refuses a visitor and a user of another collection, and reads nothing", async () => {
    const find = vi.spyOn(kit.payload, "find");

    const anonymous = await search(null, "meridian");
    const outsider = await search(customer, "meridian");

    expect(anonymous.status).toBe(401);
    expect(outsider.status).toBe(403);
    expect(find).not.toHaveBeenCalled();
  });

  it("returns no groups for a query under two characters, and reads nothing", async () => {
    const find = vi.spyOn(kit.payload, "find");

    const { status, body } = await search(kit.users.admin, " m ");

    expect(status).toBe(200);
    expect(body).toEqual({ groups: [] });
    expect(find).not.toHaveBeenCalled();
  });

  it("matches only the configured fields and returns only the rows the viewer can read", async () => {
    const { status, body } = await search(kit.users.editor, "meridian");

    expect(status).toBe(200);
    expect(body.groups.map((group) => group.group)).toEqual(["quoteRequests"]);
    expect(body.groups[0]?.label).toBe("Quote requests");
    expect(titles(body, "quoteRequests")).toEqual(["Holt & Co", "Meridian Cafe", "Vale Roasters"]);

    const cafe = body.groups[0]?.items.find((item) => item.title === "Meridian Cafe");
    expect(cafe).toEqual({
      id: expect.any(String),
      title: "Meridian Cafe",
      subtitle: "cafe@example.com",
      href: `/admin/collections/quoteRequests/${cafe?.id}`,
    });
  });

  it("gives an admin every readable group, with the source's image", async () => {
    const { body } = await search(kit.users.admin, "meridian");

    expect(body.groups.map((group) => group.group)).toEqual([
      "quoteRequests",
      "products",
      "secrets",
    ]);
    expect(titles(body, "quoteRequests")).toContain("Meridian Hidden");
    expect(body.groups[1]?.items).toEqual([
      expect.objectContaining({
        title: "Meridian 2",
        subtitle: "Espresso machines",
        image: { src: "/admin-thumb/m2.png", alt: "Meridian 2 front" },
      }),
    ]);
  });

  it("drops a source the viewer cannot read without logging it", async () => {
    const error = vi.spyOn(kit.payload.logger, "error").mockImplementation(() => undefined);

    const { body } = await search(kit.users.editor, "margin");

    expect(body.groups).toEqual([]);
    expect(error).not.toHaveBeenCalled();
  });

  it("logs and drops a source whose read fails for another reason", async () => {
    const error = vi.spyOn(kit.payload.logger, "error").mockImplementation(() => undefined);
    failing.products = true;

    const { status, body } = await search(kit.users.admin, "meridian");

    expect(status).toBe(200);
    expect(body.groups.map((group) => group.group)).toEqual(["quoteRequests", "secrets"]);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({ msg: 'admin-kit: search failed for "products"' })
    );
  });

  it("caps a source's limit at 10 and truncates the query at 80 characters", async () => {
    for (let index = 0; index < 12; index += 1) {
      await create("quoteRequests", { company: `Bulk buyer ${index}` });
    }
    await create("quoteRequests", { company: `${"a".repeat(80)}z` });

    const bulk = await search(kit.users.admin, "bulk buyer");
    const long = await search(kit.users.admin, "a".repeat(120));

    expect(bulk.body.groups[0]?.items).toHaveLength(10);
    expect(titles(long.body, "quoteRequests")).toEqual([`${"a".repeat(80)}z`]);
  });

  it("leaves out a group with no matches and a source on an unknown collection", async () => {
    const { status, body } = await search(kit.users.admin, "nothing matches this");

    expect(status).toBe(200);
    expect(body.groups).toEqual([]);
  });
});
