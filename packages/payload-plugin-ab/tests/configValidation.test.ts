import { gate } from "@focus-reactive/payload-plugin-guard";
import type { Config } from "payload";
import { afterEach, describe, expect, it, vi } from "vitest";

import { payloadGlobalAdapter } from "../src/adapters/payloadGlobal";
import { abTestingPlugin } from "../src/plugin";

const yes = gate(() => true);
const access = { createVariant: yes, splitTraffic: yes };
const generatePath = () => null;

const incoming = (): Config =>
  ({
    collections: [
      { slug: "pages", fields: [{ name: "slug", type: "text" }] },
      { slug: "media", upload: true, fields: [{ name: "slug", type: "text" }] },
      { slug: "users", auth: true, fields: [{ name: "slug", type: "text" }] },
      { slug: "notes", fields: [{ name: "title", type: "text" }] },
      {
        slug: "posts",
        fields: [{ type: "row", fields: [{ name: "slug", type: "text" }] }],
      },
      {
        slug: "articles",
        fields: [{ type: "group", label: "URL", fields: [{ name: "slug", type: "text" }] }],
      },
    ],
  }) as unknown as Config;

const apply = (options: Record<string, unknown>) =>
  abTestingPlugin({ storage: payloadGlobalAdapter(), access, ...options } as never)(incoming());

afterEach(() => {
  vi.restoreAllMocks();
});

describe("abTestingPlugin options", () => {
  it("ties the storage adapter and generateVariantData to its type argument", () => {
    const storage = payloadGlobalAdapter<{ bucket: string }>();
    expect(
      abTestingPlugin<{ bucket: string }>({
        storage,
        collections: { pages: { generatePath, generateVariantData: () => ({ bucket: "b" }) } },
        access,
      })
    ).toBeTypeOf("function");
    abTestingPlugin<{ bucket: string }>({
      storage,
      // @ts-expect-error the variant data must match the type argument
      collections: { pages: { generatePath, generateVariantData: () => ({ other: 1 }) } },
      access,
    });
  });

  it("requires access", async () => {
    await expect(
      abTestingPlugin({
        storage: payloadGlobalAdapter(),
        collections: { pages: { generatePath } },
      } as never)(incoming())
    ).rejects.toThrow(/"access" option is required/u);
  });

  it("requires at least one collection", async () => {
    await expect(apply({ collections: {} })).rejects.toThrow(/at least one collection/u);
  });

  it.each(["media", "users"])("refuses the upload or auth collection %s", async (slug) => {
    await expect(apply({ collections: { [slug]: { generatePath } } })).rejects.toThrow(
      /upload or auth collection/u
    );
  });

  it("refuses a collection without the slug field", async () => {
    await expect(apply({ collections: { notes: { generatePath } } })).rejects.toThrow(
      /no top-level field "slug"/u
    );
  });

  it.each([
    ["a row", "posts"],
    ["an unnamed group", "articles"],
  ])("finds the slug field inside %s", async (_container, slug) => {
    const config = await apply({ collections: { [slug]: { generatePath } } });
    expect(config.endpoints?.map((endpoint) => endpoint.path)).toEqual([
      "/ab/capabilities",
      "/ab/variants",
    ]);
  });

  describe("inheritedFields", () => {
    const products = {
      slug: "products",
      fields: [
        { name: "slug", type: "text" },
        { name: "price", type: "number" },
        { name: "sku", type: "text", unique: true },
        { name: "total", type: "number", virtual: true },
        { name: "rounded", type: "number", hooks: { afterRead: [() => 1] } },
        { name: "tenant", type: "text" },
        { name: "place", type: "point" },
        {
          name: "links",
          type: "group",
          hooks: { afterRead: [() => ({})] },
          fields: [{ name: "home", type: "text" }],
        },
        { name: "meta", type: "group", fields: [{ name: "canonical", type: "text" }] },
        {
          name: "stock",
          type: "group",
          fields: [{ type: "row", fields: [{ name: "code", type: "text", unique: true }] }],
        },
        { name: "seo", type: "group", localized: true, fields: [{ name: "title", type: "text" }] },
        { type: "tabs", tabs: [{ name: "specs", fields: [{ name: "weight", type: "number" }] }] },
        {
          name: "layout",
          type: "blocks",
          blocks: [],
          blockReferences: ["hero"],
        },
      ],
    };
    const hero = {
      slug: "hero",
      fields: [
        { name: "heading", type: "text" },
        { name: "inner", type: "blocks", blocks: [], blockReferences: ["hero"] },
      ],
    };
    const applyInherited = (inheritedFields: Record<string, unknown>, extra = {}) =>
      abTestingPlugin({
        storage: payloadGlobalAdapter(),
        access,
        collections: { products: { generatePath, inheritedFields, ...extra } },
      } as never)({ blocks: [hero], collections: [products] } as unknown as Config);

    it("accepts top-level fields, whole groups, blocks, and fields of named groups and tabs", async () => {
      await expect(
        applyInherited({
          price: "readOnly",
          meta: "hidden",
          seo: "readOnly",
          "specs.weight": "readOnly",
          layout: "readOnly",
        })
      ).resolves.toBeDefined();
      await expect(applyInherited({ "meta.canonical": "hidden" })).resolves.toBeDefined();
    });

    it("refuses a collection whose status differs per locale", async () => {
      const localized = { ...products, versions: { drafts: { localizeStatus: true } } };
      const applyTo = (localizeStatus: boolean) =>
        abTestingPlugin({
          storage: payloadGlobalAdapter(),
          access,
          collections: { products: { generatePath, inheritedFields: { price: "readOnly" } } },
        } as never)({
          collections: [localized],
          experimental: { localizeStatus },
        } as unknown as Config);
      await expect(applyTo(true)).rejects.toThrow(/products: .*"localizeStatus"/u);
      await expect(applyTo(false)).resolves.toBeDefined();
    });

    it.each([
      ["prise", /"prise" does not exist/u],
      ["slug", /"slug" is the slug: a variant has its own/u],
      ["tenant", /"tenant" is the tenant field/u],
      ["sku", /"sku" is unique/u],
      ["stock", /"stock" holds "stock.code", which is unique/u],
      ["total", /"total" stores no value/u],
      ["rounded", /"rounded" is changed by an afterRead hook/u],
      ["links.home", /"links.home" is inside "links", which an afterRead hook changes/u],
      ["place", /"place" is a point/u],
      ["seo.title", /inside the localized "seo"; list "seo"/u],
      ["specs", /"specs" is a tab/u],
      ["layout.hero.heading", /inside the rows of "layout"/u],
    ])("refuses %s and says why", async (path, reason) => {
      await expect(
        applyInherited({ [path]: "readOnly" }, { tenantField: "tenant" })
      ).rejects.toThrow(reason);
    });

    it.each([
      ["hasMany", { type: "relationship", relationTo: "tenants", hasMany: true }],
      ["several collections", { type: "relationship", relationTo: ["tenants", "users"] }],
      ["a value per locale", { type: "text", localized: true }],
    ])("refuses a tenant field with %s", async (_name, field) => {
      const collection = {
        slug: "products",
        fields: [products.fields[0], { name: "t", ...field }],
      };
      const boot = abTestingPlugin({
        storage: payloadGlobalAdapter(),
        access,
        collections: { products: { generatePath, tenantField: "t" } },
      } as never)({ collections: [collection] } as unknown as Config);
      await expect(boot).rejects.toThrow(/tenantField: "t" can hold more than one tenant/u);
    });

    it("refuses a field of a unique index that spans several fields", async () => {
      const indexed = { ...products, indexes: [{ fields: ["price", "tenant"], unique: true }] };
      const boot = abTestingPlugin({
        storage: payloadGlobalAdapter(),
        access,
        collections: { products: { generatePath, inheritedFields: { price: "readOnly" } } },
      } as never)({ blocks: [hero], collections: [indexed] } as unknown as Config);
      await expect(boot).rejects.toThrow(/"price" is part of the unique index on price, tenant/u);
    });

    it("refuses an unknown mode and a field listed twice, reporting every problem at once", async () => {
      const boot = applyInherited({
        price: "disabled",
        meta: "hidden",
        "meta.canonical": "readOnly",
      });
      await expect(boot).rejects.toThrow(/"price" takes "readOnly" or "hidden", not "disabled"/u);
      await expect(boot).rejects.toThrow(/"meta.canonical" is already inherited with "meta"/u);
    });
  });

  it("registers only its own collection and global when disabled", async () => {
    const config = await apply({ enabled: false, collections: { pages: { generatePath } } });
    expect(config.collections?.map((collection) => collection.slug)).toEqual([
      "pages",
      "media",
      "users",
      "notes",
      "posts",
      "articles",
      "ab-experiments",
    ]);
    expect(config.globals?.map((global) => global.slug)).toEqual(["_abManifest"]);
    expect(config.endpoints?.map((endpoint) => endpoint.path)).toEqual(["/ab/capabilities"]);
  });
});
