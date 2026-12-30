import { rmSync } from "node:fs";

import { filter, withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import {
  buildConfig,
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  createLocalReq,
  docAccessOperation,
  type Field,
  getPayload,
  handleEndpoints,
  type Payload,
  type Where,
} from "payload";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { abTestingPlugin } from "../../src/plugin";
import {
  abOptions,
  type Booted,
  collections,
  createUser,
  json,
  login,
  manifestOf,
  policy,
  temporaryDirectory,
} from "../support/fixture";

type Doc = Record<string, unknown> & { id: number };

const isAdmin = policy.plugins.ab.splitTraffic;

const UNREADABLE_OWNER = -1;

let refuseVariants = false;

const encrypted = (value: string) => `encrypted:${value.replace("encrypted:", "")}`;

const pricedFields: Field[] = [
  {
    name: "note",
    type: "text",
    validate: (_value: unknown, { data }: { data: unknown }) =>
      !(refuseVariants && (data as Doc)._abVariantOf) || "A note is missing",
  },
  { name: "price", type: "number" },
  { name: "priceWithTax", type: "number" },
  { name: "currency", type: "text" },
  { name: "sku", type: "text" },
  { name: "label", type: "text", localized: true },
  { name: "related", type: "relationship", relationTo: "pages" as never, hasMany: true },
  {
    type: "tabs",
    tabs: [
      {
        name: "meta",
        label: "Meta",
        fields: [
          { type: "row", fields: [{ name: "canonical", type: "text" }] },
          { name: "description", type: "text" },
          {
            name: "apiKey",
            type: "text",
            hooks: {
              beforeChange: [({ value }) => value && encrypted(value)],
              afterRead: [({ value }) => value?.replace(encrypted(""), "")],
            },
          },
        ],
      },
    ],
  },
  { name: "tiers", type: "array", fields: [{ name: "name", type: "text", localized: true }] },
  {
    name: "sections",
    type: "blocks",
    blocks: [{ slug: "hero", fields: [{ name: "heading", type: "text" }] }],
  },
  { name: "settings", type: "json" },
  { name: "startsAt", type: "date", timezone: true },
];

const withTax = (price: unknown) => Number(price) * 2;

const projectHook: CollectionBeforeChangeHook = ({ data, originalDoc, req }) => {
  data.priceWithTax = withTax(data.price);
  return req.context.projectOverwrites
    ? Object.assign(data, { slug: "from-hook", price: 1000 + originalDoc.id, tiers: [] })
    : data;
};

const touchOtherDocument: CollectionAfterChangeHook = async ({ doc, req }) => {
  const { touch } = req.context as { touch?: { after: number; id: number; data?: object } };
  if (!touch || touch.after !== doc.id) return;
  req.context.touch = undefined;
  await req.payload.update({
    collection: "pages" as never,
    id: touch.id,
    data: { title: "Touched", ...touch.data } as never,
    req,
  });
};

const inheritedFields = {
  price: "readOnly",
  priceWithTax: "hidden",
  currency: "hidden",
  sku: "readOnly",
  label: "readOnly",
  related: "readOnly",
  "meta.canonical": "readOnly",
  tiers: "readOnly",
  sections: "readOnly",
  settings: "readOnly",
  startsAt: "readOnly",
} as const;

let booted: Booted;
let payload: Payload;
let editorId: number;
let editor: Record<string, string>;
let admin: Record<string, string>;
let original: Doc;

const bootPriced = async (): Promise<Booted> => {
  const dir = temporaryDirectory();
  const config = await withAccessPolicy(
    {
      ...policy,
      collections: {
        ...policy.collections,
        pages: {
          ...policy.collections.pages,
          read: filter(({ req }): Where | false =>
            req.user
              ? { owner: { not_equals: UNREADABLE_OWNER }, tenant: { not_equals: "b" } }
              : false
          ),
          fields: { sku: { update: isAdmin } },
        },
      },
    },
    buildConfig({
      secret: "ab-integration-secret",
      telemetry: false,
      typescript: { autoGenerate: false },
      db: sqliteAdapter({ client: { url: `file:${dir}/test.db` } }),
      admin: { user: "users" },
      localization: { locales: ["en", "de"], defaultLocale: "en" },
      collections: collections(dir).map((collection) =>
        collection.slug === "pages"
          ? {
              ...collection,
              fields: [...collection.fields, ...pricedFields],
              hooks: { beforeChange: [projectHook], afterChange: [touchOtherDocument] },
            }
          : collection
      ),
      plugins: [
        abTestingPlugin({
          ...abOptions,
          collections: { pages: { ...abOptions.collections.pages, inheritedFields } },
        }),
      ],
    })
  );
  const instance = await getPayload({ config });
  return {
    payload: instance,
    request: (path, init) =>
      handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, init) }),
    cleanup: async () => {
      await instance.db.destroy?.();
      rmSync(dir, { recursive: true, force: true });
    },
  };
};

const read = async (id: number, options: { draft?: boolean } = {}) =>
  (await payload.findByID({
    collection: "pages" as never,
    id,
    depth: 0,
    locale: "all" as never,
    ...options,
  })) as unknown as Doc;

const patch = (id: number, body: unknown, query = "", headers = editor) =>
  booted.request(`/pages/${id}${query}`, json(body, headers, "PATCH"));

const versionsOf = async (id: number) =>
  (
    await payload.countVersions({
      collection: "pages" as never,
      where: { parent: { equals: id } },
    })
  ).totalDocs;

const createVariant = async () => {
  const response = await booted.request(
    "/ab/variants",
    json({ collection: "pages", id: original.id }, editor)
  );
  expect(response.status).toBe(201);
  return ((await response.json()) as { id: number }).id;
};

const withoutRowIds = (rows: unknown) => (rows as Doc[]).map(({ id: _id, ...row }) => row);

const expectOriginalValues = (variant: Doc, from: Doc) => {
  for (const name of ["price", "priceWithTax", "currency", "sku", "label", "related", "settings"]) {
    expect(variant[name], name).toEqual(from[name]);
  }
  expect((variant.meta as Doc).canonical).toBe((from.meta as Doc).canonical);
  expect(withoutRowIds(variant.tiers)).toEqual(withoutRowIds(from.tiers));
  expect(withoutRowIds(variant.sections)).toEqual(withoutRowIds(from.sections));
};

const newValues = (related: number) => ({
  price: 20,
  currency: "EUR",
  label: "New label",
  related: [related],
  meta: { canonical: "/new" },
  tiers: [{ name: "New tier" }, { name: "Second tier" }],
  sections: [{ blockType: "hero", heading: "New heading" }],
  settings: { id: "kept", nested: [{ id: 1 }] },
});

let count = 0;

const createPage = async (data: object = {}) => {
  count += 1;
  return (await payload.create({
    collection: "pages" as never,
    data: {
      title: "Page",
      slug: `page-${count}`,
      owner: editorId,
      tenant: "a",
      price: 10,
      _status: "published",
      ...data,
    } as never,
  })) as unknown as Doc;
};

const createVariantOf = ({ id, slug }: Doc) =>
  createPage({ slug: `${slug as string}--v`, _abVariantOf: id });

const patchMany = (ids: number[], body: object, headers = editor) =>
  booted.request(`/pages?where[id][in]=${ids.join(",")}`, json(body, headers, "PATCH"));

const pricesOf = async (ids: number[]) =>
  (await Promise.all(ids.map((id) => read(id)))).map(({ price }) => price);

beforeAll(async () => {
  booted = await bootPriced();
  ({ payload } = booted);
  editorId = (await createUser(payload, "editor@test.local", ["editor"])).id as number;
  editor = await login(booted, "users", "editor@test.local");
  await createUser(payload, "every-right@test.local", ["admin"]);
  admin = await login(booted, "users", "every-right@test.local");
});

beforeEach(async () => {
  count += 1;
  original = (await payload.create({
    collection: "pages" as never,
    data: {
      title: "Original",
      slug: `page-${count}`,
      owner: editorId,
      tenant: "a",
      _status: "published",
      price: 10,
      currency: "USD",
      sku: "A1",
      label: "Label",
      meta: { canonical: "/old", description: "Own" },
      tiers: [{ name: "Tier" }],
      sections: [{ blockType: "hero", heading: "Heading" }],
      settings: { id: "kept" },
    } as never,
  })) as unknown as Doc;
  const [tier] = original.tiers as Doc[];
  original = (await payload.update({
    collection: "pages" as never,
    id: original.id,
    locale: "de" as never,
    data: { label: "Etikett", tiers: [{ id: tier?.id, name: "Stufe" }] } as never,
  })) as unknown as Doc;
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("writing to a variant as a user", () => {
  it("keeps the slug and every inherited field, and saves the rest", async () => {
    const id = await createVariant();
    const before = await read(id);
    const response = await patch(id, {
      slug: "taken-over",
      title: "Variant title",
      ...newValues(original.id),
    });
    expect(response.status).toBe(200);
    const after = await read(id);
    expect(after.title).toMatchObject({ en: "Variant title" });
    expect(after.slug).toBe(before.slug);
    expectOriginalValues(after, await read(original.id));
  });

  it("keeps the slug on a bulk update", async () => {
    const id = await createVariant();
    const { slug } = await read(id);
    const response = await booted.request(
      `/pages?where[id][equals]=${id}`,
      json({ slug: "bulk", price: 99 }, editor, "PATCH")
    );
    expect(response.status).toBe(200);
    expect(await read(id)).toMatchObject({ slug, price: 10 });
  });

  it.each([
    ["a null locale value", { label: null, tiers: null, sections: null }, "?locale=de"],
    ["another locale", { label: "Mine", tiers: [{ name: "Mine" }] }, "?locale=de"],
    ["a draft", { price: 5, slug: "mine", _status: "draft" }, "?draft=true"],
    ["an autosave", { price: 5, slug: "mine", _status: "draft" }, "?draft=true&autosave=true"],
  ])("keeps the original's values on a write with %s", async (_case, body, query) => {
    const id = await createVariant();
    const { slug } = await read(id);
    expect((await patch(id, body, query)).status).toBe(200);
    const from = await read(original.id);
    for (const draft of [false, true]) {
      const variant = await read(id, { draft });
      expect(variant.slug).toBe(slug);
      expectOriginalValues(variant, from);
    }
  });

  it("keeps the original's values when an older version is restored", async () => {
    const id = await createVariant();
    await patch(id, { title: "Second" });
    const { docs } = await payload.findVersions({
      collection: "pages" as never,
      where: { parent: { equals: id } },
      sort: "createdAt",
    });
    await patch(original.id, newValues(original.id));
    const response = await booted.request(`/pages/versions/${docs[0]?.id}`, json({}, editor));
    expect(response.status).toBe(200);
    expectOriginalValues(await read(id), await read(original.id));
  });

  it("does not unlock the fields for someone who may not update the original", async () => {
    const id = await createVariant();
    const other = await createUser(payload, `other-${count}@test.local`, ["editor"]);
    await payload.update({ collection: "pages" as never, id, data: { owner: other.id } as never });
    const headers = await login(booted, "users", other.email as string);
    const send = (body: unknown) => booted.request(`/pages/${id}`, json(body, headers, "PATCH"));
    expect((await send({ _abVariantOf: null, price: 5 })).status).toBe(403);
    expect((await send({ price: 5, slug: "mine" })).status).toBe(200);
    expect((await read(id)).price).toBe(10);
  });

  it("changes the same fields on the original", async () => {
    const response = await patch(original.id, { slug: "renamed", price: 11 });
    expect(response.status).toBe(200);
    expect(await read(original.id)).toMatchObject({ slug: "renamed", price: 11 });
    await patch(original.id, { slug: `page-${count}` });
  });

  it("keeps the project's own field rule on the original and the variant", async () => {
    const id = await createVariant();
    await patch(original.id, { sku: "B2" });
    await patch(id, { sku: "B2" });
    expect((await read(original.id)).sku).toBe("A1");
    expect((await read(id)).sku).toBe("A1");
  });

  it("reports the fields as read-only to the admin on the variant only", async () => {
    const id = await createVariant();
    const { docs } = await payload.find({
      collection: "users",
      where: { id: { equals: editorId } },
    });
    const user = { ...docs[0], collection: "users" };
    const canUpdate = async (docId: number) => {
      const req = await createLocalReq({ user: user as never }, payload);
      const { fields } = (await docAccessOperation({
        id: docId,
        collection: payload.collections["pages" as never] as never,
        req,
      })) as unknown as { fields: Record<string, { update?: boolean } | true> };
      return (name: string) => {
        const field = fields[name];
        return field === true || Boolean(field?.update);
      };
    };
    const onOriginal = await canUpdate(original.id);
    const onVariant = await canUpdate(id);
    for (const name of ["slug", "price", "currency", "tiers"]) {
      expect(onOriginal(name), name).toBe(true);
      expect(onVariant(name), name).toBe(false);
    }
    expect(onVariant("title")).toBe(true);
  });
});

describe("writing to a variant with access off", () => {
  it.each([
    ["project code", { data: { slug: "by-code", price: 5 } }],
    ["a project hook", { data: { title: "Saved" }, context: { projectOverwrites: true } }],
  ])("keeps the slug and the inherited fields when %s changes them", async (_case, write) => {
    const id = await createVariant();
    const { slug } = await read(id);
    await payload.update({ collection: "pages" as never, id, ...write } as never);
    const variant = await read(id);
    expect(variant.slug).toBe(slug);
    expectOriginalValues(variant, await read(original.id));
  });

  it("gives a variant the original's new values even when a project hook overwrites them", async () => {
    const id = await createVariant();
    await payload.update({
      collection: "pages" as never,
      id: original.id,
      data: { currency: "EUR" },
      context: { projectOverwrites: true },
    } as never);
    const from = await read(original.id);
    expect(from).toMatchObject({ currency: "EUR", price: 1000 + original.id });
    expectOriginalValues(await read(id), from);
    await patch(original.id, { slug: `page-${count}` });
  });

  it("does not give the new values to a variant of another original that a project hook saves", async () => {
    const id = await createVariant();
    const other = (await payload.create({
      collection: "pages" as never,
      data: { slug: `other-${count}`, price: 7, _status: "published" } as never,
    })) as unknown as Doc;
    const variantOfOther = (await payload.create({
      collection: "pages" as never,
      data: { slug: `other-${count}--v`, _abVariantOf: other.id, _status: "published" } as never,
    })) as unknown as Doc;
    await payload.update({
      collection: "pages" as never,
      id: original.id,
      data: { price: 20 },
      context: { touch: { after: id, id: variantOfOther.id } },
    } as never);
    expect((await read(id)).price).toBe(20);
    expect(await read(variantOfOther.id)).toMatchObject({ title: { en: "Touched" }, price: 7 });
  });

  it("lets a page that leaves the test take its own values", async () => {
    const id = await createVariant();
    await payload.update({
      collection: "pages" as never,
      id,
      data: { _abVariantOf: null, slug: `standalone-${count}`, price: 5 } as never,
    });
    expect(await read(id)).toMatchObject({ slug: `standalone-${count}`, price: 5 });
  });
});

describe("creating or linking a variant with other values", () => {
  it("takes the original's values when a variant is created over REST", async () => {
    const response = await booted.request(
      "/pages",
      json(
        {
          title: "Linked",
          slug: `linked-${count}`,
          owner: editorId,
          tenant: "a",
          _abVariantOf: original.id,
          _abPassPercentage: 1,
          price: 1,
        },
        editor
      )
    );
    expect(response.status).toBe(201);
    const { doc } = (await response.json()) as { doc: Doc };
    expectOriginalValues(await read(doc.id, { draft: true }), await read(original.id));
  });

  it("restores the original's values after a write with access off", async () => {
    const id = await createVariant();
    await payload.update({
      collection: "pages" as never,
      id,
      data: { price: 5 } as never,
      overrideAccess: true,
    });
    expect((await read(id)).price).toBe(10);
  });

  it("uses the published values while the original has unpublished edits", async () => {
    await patch(original.id, { price: 77, _status: "draft" }, "?draft=true");
    const id = await createVariant();
    expect((await read(id, { draft: true })).price).toBe(10);
  });
});

describe("saving the original", () => {
  it("takes the time zone of a date along with it", async () => {
    const id = await createVariant();
    const startsAt = "2027-01-01T10:00:00.000Z";
    const zone = { startsAt_tz: "America/New_York" };
    expect((await patch(original.id, { startsAt, ...zone })).status).toBe(200);
    await patch(id, { startsAt_tz: "Europe/Berlin" });
    expect(await read(id, { draft: true })).toMatchObject({ startsAt, ...zone });
  });

  it("updates a variant without unpublished edits, in every locale", async () => {
    const id = await createVariant();
    const response = await patch(original.id, newValues(original.id));
    expect(response.status).toBe(200);
    const from = await read(original.id);
    expect(from).toMatchObject({ price: 20, label: { en: "New label", de: "Etikett" } });
    const variant = await read(id);
    expectOriginalValues(variant, from);
    expect(variant._status).toBe("published");
    expect((variant.meta as Doc).description).toBe("Own");
    expect((variant.settings as Doc).id).toBe("kept");
  });

  it("carries a change made in another locale, with the rows' other locales", async () => {
    const id = await createVariant();
    const [tier] = (await read(original.id)).tiers as Doc[];
    await patch(
      original.id,
      { label: "Neu", tiers: [{ id: tier?.id, name: "Neue Stufe" }] },
      "?locale=de"
    );
    const variant = await read(id);
    expect(variant.label).toEqual({ en: "Label", de: "Neu" });
    expect(withoutRowIds(variant.tiers)).toEqual([{ name: { en: "Tier", de: "Neue Stufe" } }]);
  });

  it("updates a variant with unpublished edits without publishing them", async () => {
    const id = await createVariant();
    await patch(id, { title: "Unfinished", _status: "draft" }, "?draft=true");
    const databaseWrite = vi.spyOn(payload.db, "updateOne");
    await patch(original.id, newValues(original.id));
    const writtenRelations = databaseWrite.mock.calls
      .map(([args]) => args)
      .filter((args) => "id" in args && args.id === id && "related" in args.data)
      .map(({ data }) => data.related);
    databaseWrite.mockRestore();
    expect(writtenRelations).toEqual([[original.id]]);
    const from = await read(original.id);
    const published = await read(id);
    const draft = await read(id, { draft: true });
    expect(from.priceWithTax).toBe(withTax(from.price));
    expectOriginalValues(published, from);
    expectOriginalValues(draft, from);
    expect((published.meta as Doc).description).toBe("Own");
    expect(published.title).toMatchObject({ en: "Original" });
    expect(draft).toMatchObject({ title: { en: "Unfinished" }, _status: "draft" });
  });

  it("fails and names the variant when a variant cannot be saved", async () => {
    const id = await createVariant();
    refuseVariants = true;
    const response = await patch(original.id, { price: 30 });
    refuseVariants = false;
    expect(response.status).toBe(400);
    const { errors } = (await response.json()) as { errors: { message: string }[] };
    expect(errors[0]?.message).toMatch(
      new RegExp(`^The variant ${id} cannot take the values`, "u")
    );
  });

  it("does not name a refusing variant to someone who cannot read it", async () => {
    const id = await createVariant();
    await payload.update({
      collection: "pages" as never,
      id,
      data: { owner: UNREADABLE_OWNER } as never,
    });
    expect((await booted.request(`/pages/${id}`, { headers: editor })).status).toBe(404);
    refuseVariants = true;
    const response = await patch(original.id, { price: 30 });
    refuseVariants = false;
    expect(response.status).toBe(400);
    const body = await response.text();
    expect(body).toContain("A variant of this page that you cannot open");
    expect(body).not.toMatch(new RegExp(`variant ${id}|Note`, "u"));
  });

  it("clears a value the original no longer has", async () => {
    const id = await createVariant();
    await patch(original.id, { price: null, tiers: [], sections: [] });
    const variant = await read(id);
    expect(variant.price).toBeNull();
    expect(variant.tiers).toEqual([]);
    expect(variant.sections).toEqual([]);
  });

  it("changes no variant on a draft save of a published original", async () => {
    const id = await createVariant();
    const versions = await versionsOf(id);
    await patch(original.id, { price: 50, _status: "draft" }, "?draft=true");
    expect((await read(id)).price).toBe(10);
    expect(await versionsOf(id)).toBe(versions);
  });

  it("never publishes a value the original only has as a draft", async () => {
    const publishedVersionsWithPrice = async (id: number, price: number) =>
      (
        await payload.countVersions({
          collection: "pages" as never,
          where: {
            and: [
              { parent: { equals: id } },
              { "version._status": { equals: "published" } },
              { "version.price": { equals: price } },
            ],
          },
        })
      ).totalDocs;
    const id = await createVariant();
    await patch(original.id, { price: 60, _status: "draft" });
    expect(await read(id, { draft: true })).toMatchObject({ price: 60, _status: "draft" });
    expect(await publishedVersionsWithPrice(id, 60)).toBe(0);
    await patch(id, { _status: "published" });
    await patch(original.id, { price: 70, _status: "draft" }, "?draft=true");
    expect(await read(id)).toMatchObject({ _status: "draft" });
    expect(await publishedVersionsWithPrice(id, 70)).toBe(0);
  });

  it("writes nothing to a variant that already has the values", async () => {
    const id = await createVariant();
    const versions = await versionsOf(id);
    await patch(original.id, { title: "Only the title" });
    expect(await versionsOf(id)).toBe(versions);
  });
});

describe("a policy rule for an inherited field", () => {
  it("does not open the field on a variant", async () => {
    const id = await createVariant();
    await patch(id, { sku: "C3" }, "", admin);
    expect((await read(id)).sku).toBe("A1");
  });
});

describe("a request that hides the link from the response", () => {
  const forged = () => ({
    title: "Forged",
    slug: `forged-${count}`,
    owner: editorId,
    tenant: "a",
    _abVariantOf: original.id,
    _abPassPercentage: 1,
    price: 1,
    sku: "FORGED",
    _status: "published",
  });

  it("still gives a created variant the original's values", async () => {
    const response = await booted.request("/pages?select[title]=true", json(forged(), editor));
    expect(response.status).toBe(201);
    const { doc } = (await response.json()) as { doc: Doc };
    expect(await read(doc.id)).toMatchObject({ price: 10, sku: "A1", _status: "published" });
  });

  it("refuses to link a page whose listed field the user may not change", async () => {
    const { id } = await createPage({ price: 1, sku: "OWN" });
    const response = await patch(id, { _abVariantOf: original.id });
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("Create a new variant instead");
    expect(await read(id)).toMatchObject({ _abVariantOf: null, price: 1, sku: "OWN" });
  });

  it("still gives a linked page the original's values", async () => {
    const { id } = await createPage({ price: 1 });
    await patch(id, { _abVariantOf: original.id }, "?select[title]=true", admin);
    expect((await read(id)).price).toBe(10);
  });

  it("still gives a duplicate the original's values", async () => {
    const { id } = await createPage({ price: 1 });
    const response = await booted.request(
      `/pages/${id}/duplicate?select[title]=true`,
      json({ slug: `copy-${count}`, _abVariantOf: original.id, _status: "published" }, editor)
    );
    const { doc } = (await response.json()) as { doc: Doc };
    expect(await read(doc.id, { draft: true })).toMatchObject({
      _abVariantOf: original.id,
      price: 10,
    });
  });

  it("does not publish traffic shares staged with a draft save", async () => {
    const id = await createVariant();
    await patch(id, { _status: "published" });
    await payload.update({
      collection: "pages" as never,
      id: original.id,
      data: { _abPendingPercentages: { [id]: 40 }, _status: "draft" } as never,
      draft: true,
      select: { title: true } as never,
    });
    expect((await read(id))._abPassPercentage).toBe(1);
    expect((await read(id, { draft: true }))._abPassPercentage).toBe(40);
  });
});

describe("one request that saves many documents", () => {
  it("gives every page linked in a bulk update the original's values", async () => {
    const ids: number[] = [];
    for (let index = 0; index < 8; index += 1) ids.push((await createPage({ price: 1 })).id);
    const response = await patchMany(ids, { _abVariantOf: original.id }, admin);
    expect(((await response.json()) as { errors: unknown[] }).errors).toEqual([]);
    expect(await pricesOf(ids)).toEqual(ids.map(() => 10));
  });

  it("gives the variants of every original in a bulk update the new values", async () => {
    const originals: number[] = [];
    const variants: number[] = [];
    for (let index = 0; index < 10; index += 1) {
      const page = await createPage({ tiers: [{ name: "Tier" }] });
      originals.push(page.id);
      variants.push((await createVariantOf(page)).id);
    }
    const response = await patchMany(originals, { price: 500, tiers: [{ name: "New" }] });
    expect(((await response.json()) as { errors: unknown[] }).errors).toEqual([]);
    expect(await pricesOf(originals)).toEqual(originals.map(() => 500));
    expect(await pricesOf(variants)).toEqual(variants.map(() => 500));
  });

  it("keeps the title of every document in its own locale", async () => {
    const originals: number[] = [];
    for (let index = 0; index < 6; index += 1) {
      const page = await createPage();
      originals.push(page.id);
      await createVariantOf(page);
    }
    await patchMany(originals, { title: "Bulk", label: "Bulk" });
    for (const id of originals) expect((await read(id)).title).toEqual({ en: "Bulk" });
  });

  it("keeps the locale of the request for the operations after a save", async () => {
    await createVariant();
    const page = await createPage();
    const req = await createLocalReq({}, payload);
    for (const id of [original.id, page.id]) {
      await payload.update({
        collection: "pages" as never,
        id,
        data: { title: "Second" } as never,
        req,
      });
    }
    expect((await read(page.id)).title).toEqual({ en: "Second" });
  });

  it("gives a variant the values of an original that a project hook saves meanwhile", async () => {
    const id = await createVariant();
    const other = await createPage({ price: 7 });
    const variantOfOther = await createVariantOf(other);
    await payload.update({
      collection: "pages" as never,
      id: original.id,
      data: { price: 20 },
      context: { touch: { after: id, id: other.id, data: { price: 2020 } } },
    } as never);
    expect(await pricesOf([id, other.id, variantOfOther.id])).toEqual([20, 2020, 2020]);
  });
});

describe("a bulk update of a page together with its variant", () => {
  it("gives the variant the new values and saves its own", async () => {
    const page = await createPage();
    const variant = await createVariantOf(page);
    const unrelated = await createPage();
    const ids = [page.id, variant.id, unrelated.id];
    const response = await patchMany(ids, { price: 21, title: "Bulk" });
    expect(response.status).toBe(200);
    expect(await pricesOf(ids)).toEqual([21, 21, 21]);
    expect((await read(variant.id)).title).toEqual({ en: "Bulk" });
  });
});

describe("a variant whose draft and published version differ", () => {
  it("keeps its own content when a version of the original is restored", async () => {
    const page = await createPage({ label: "Label" });
    await patch(page.id, { label: "Etikett" }, "?locale=de");
    const { id } = await createVariantOf(page);
    await patch(id, { title: "Variant title" });
    const { docs } = await payload.findVersions({
      collection: "pages" as never,
      where: { parent: { equals: page.id } },
      sort: "createdAt",
    });
    const restored = await booted.request(
      `/pages/versions/${String(docs[0]?.id)}`,
      json({}, editor)
    );
    expect(restored.status).toBe(200);
    expect((await read(page.id)).label).toEqual({ en: "Label" });
    expect(await read(id)).toMatchObject({
      title: { en: "Variant title" },
      label: { en: "Label" },
      _status: "published",
    });
  });

  it.each([
    ["leaves the test", async () => null],
    ["moves to another original", async () => (await createPage()).id],
  ])("keeps the published version up to date while a draft %s", async (_case, target) => {
    const id = await createVariant();
    await patch(id, { _status: "published" });
    await patch(id, { _abVariantOf: await target(), _status: "draft" }, "?draft=true");
    await patch(original.id, { price: 999 });
    expect(await read(id)).toMatchObject({
      _abVariantOf: original.id,
      _status: "published",
      price: 999,
    });
  });

  it("leaves the stored neighbours of an inherited field alone", async () => {
    const storedKey = async (id: number) =>
      (
        (await payload.db.findOne({
          collection: "pages" as never,
          where: { id: { equals: id } },
        })) as unknown as { meta: Doc }
      ).meta.apiKey;
    const id = await createVariant();
    await patch(id, { meta: { apiKey: "secret" }, _status: "published" });
    expect(await storedKey(id)).toBe("encrypted:secret");
    await patch(id, { title: "Unfinished", _status: "draft" }, "?draft=true");
    await patch(original.id, { meta: { canonical: "/new" } });
    expect(((await read(id)).meta as Doc).canonical).toBe("/new");
    expect(await storedKey(id)).toBe("encrypted:secret");
  });
});

describe("the tenant of an original with variants", () => {
  it("cannot be changed by a user", async () => {
    await createVariant();
    const response = await patch(original.id, { tenant: "b" });
    expect(response.status).toBe(400);
    expect(await response.text()).toContain("has variants");
    expect((await read(original.id)).tenant).toBe("a");
  });

  it("can be changed once the page has no variants", async () => {
    expect((await patch(original.id, { tenant: "c" })).status).toBe(200);
  });

  it("stops the values from reaching variants left in the old tenant", async () => {
    const id = await createVariant();
    await payload.update({
      collection: "pages" as never,
      id: original.id,
      data: { tenant: "b" } as never,
    });
    await payload.update({
      collection: "pages" as never,
      id: original.id,
      data: { price: 31337 } as never,
    });
    expect((await read(id, { draft: true })).price).toBe(10);
  });
});

describe("links and tenants that differ between a draft and the published version", () => {
  const save = (id: number, body: object) => patch(id, { ...body, _status: "published" });
  const saveDraft = (id: number, body: object) =>
    patch(id, { ...body, _status: "draft" }, "?draft=true");

  it("stops serving a page that left the test through a draft", async () => {
    const page = await createPage();
    const variant = await createPage({ _abVariantOf: page.id, _abPassPercentage: 1 });
    const servedVariants = async () =>
      (await manifestOf(payload))?.[`/en/${page.slug as string}`] ?? [];
    expect(await servedVariants()).toHaveLength(1);
    await saveDraft(variant.id, { _abVariantOf: null });
    expect(await servedVariants()).toHaveLength(1);
    await save(variant.id, { price: 777 });
    expect(await servedVariants()).toEqual([]);
    expect((await read(variant.id)).price).toBe(777);
  });

  it("refuses a variant in the tenant that its original has only in a draft", async () => {
    const page = await createPage();
    expect((await saveDraft(page.id, { tenant: "c" })).status).toBe(200);
    for (const tenant of ["a", "c"]) {
      const body = { slug: `cross-${count}`, tenant, owner: editorId, _abVariantOf: page.id };
      const response = await booted.request("/pages", json(body, editor));
      expect(response.status).toBe(400);
      expect(await response.text()).toContain("same tenant");
    }
  });

  it("counts a variant that is linked only in its draft", async () => {
    const page = await createPage();
    const linked = await createPage();
    const link = { _abVariantOf: page.id, _status: "draft" };
    expect((await patch(linked.id, link, "?draft=true", admin)).status).toBe(200);
    const other = await createPage();
    expect((await patch(page.id, { tenant: "c" })).status).toBe(400);
    expect((await patch(page.id, { _abVariantOf: other.id })).status).toBe(400);
  });

  it("refuses a variant of a page that is still a published variant", async () => {
    const page = await createPage();
    const variant = await createVariantOf(page);
    await saveDraft(variant.id, { _abVariantOf: null });
    const response = await patch((await createPage()).id, { _abVariantOf: variant.id });
    expect(response.status).toBe(400);
  });
});
