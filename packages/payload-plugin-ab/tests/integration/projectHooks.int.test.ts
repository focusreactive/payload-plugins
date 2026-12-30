import { rmSync } from "node:fs";

import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import {
  APIError,
  buildConfig,
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
  type Field,
  getPayload,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
} from "payload";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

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
type Page = { doc: Doc; data?: Record<string, unknown>; req: PayloadRequest };

let beforePage: ((page: Page) => unknown) | undefined;
let afterPage: ((page: Page) => unknown) | undefined;
let afterArticle: ((page: Page) => unknown) | undefined;
/** Rules a project adds once it has pages: they cannot handle a page that is not translated. */
let isStrict = false;

const beforeChange: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  await beforePage?.({ doc: { ...originalDoc, ...data }, data, req });
};
const afterChange: CollectionAfterChangeHook = async ({ doc, req, collection }) => {
  const project = collection.slug === "pages" ? afterPage : afterArticle;
  await project?.({ doc, req });
};

const boot = async (transactionOptions?: object): Promise<Booted> => {
  const dir = temporaryDirectory();
  const config = await withAccessPolicy(
    policy,
    buildConfig({
      secret: "ab-integration-secret",
      telemetry: false,
      typescript: { autoGenerate: false },
      db: sqliteAdapter({ client: { url: `file:${dir}/test.db` }, transactionOptions }),
      admin: { user: "users" },
      localization: { locales: ["en", "de"], defaultLocale: "en" },
      collections: collections(dir).map((collection) => {
        if (collection.slug === "articles")
          return { ...collection, hooks: { afterChange: [afterChange] } };
        if (collection.slug !== "pages") return collection;
        return {
          ...collection,
          trash: true,
          fields: [
            ...collection.fields.filter(
              (field) => !("name" in field && ["slug", "title"].includes(field.name as string))
            ),
            { name: "title", type: "text", localized: true, required: true },
            { name: "label", type: "text", localized: true, required: true },
            { name: "slug", type: "text", localized: true },
            { name: "price", type: "number" },
            {
              name: "teaser",
              type: "text",
              localized: true,
              admin: { condition: ({ title }) => !isStrict || title.length > 0 },
            },
            {
              name: "source",
              type: "relationship",
              relationTo: "articles",
              localized: true,
              validate: async (value: unknown, { req }: { req: PayloadRequest }) => {
                if (!isStrict) return true;
                const id = value as number;
                const article = { collection: "articles" as never, id, req };
                return Boolean(await req.payload.findByID(article));
              },
            } as Field,
            {
              name: "author",
              type: "text",
              validate: (value: unknown) => !isStrict || Boolean(value) || "Name the author.",
            },
            {
              name: "tiers",
              type: "array",
              fields: [{ name: "name", type: "text", localized: true }],
            },
            {
              name: "plans",
              type: "array",
              fields: [{ name: "name", type: "text", localized: true, required: true }],
            },
          ],
          hooks: {
            beforeChange: [beforeChange],
            afterChange: [afterChange],
            afterRead: [
              ({ doc }) => (isStrict ? { ...doc, url: `/${doc.slug?.trim() ?? ""}` } : doc),
            ],
          },
        };
      }),
      plugins: [
        abTestingPlugin({
          ...abOptions,
          collections: {
            pages: {
              ...abOptions.collections.pages,
              inheritedFields: {
                price: "readOnly",
                label: "readOnly",
                tiers: "readOnly",
                plans: "readOnly",
              },
            },
          },
        }),
      ],
    })
  );
  // Payload pushes the same schema only once per process, also to another database.
  vi.stubEnv("PAYLOAD_FORCE_DRIZZLE_PUSH", "true");
  const payload = await getPayload({ config, key: dir });
  vi.unstubAllEnvs();
  return {
    payload,
    request: (path, init) =>
      handleEndpoints({
        config,
        payloadInstanceCacheKey: dir,
        request: new Request(`http://localhost/api${path}`, init),
      }),
    cleanup: async () => {
      await payload.db.destroy?.();
      rmSync(dir, { recursive: true, force: true });
    },
  };
};

describe.each([
  ["without transactions", undefined],
  ["with transactions", {}],
])("a save that meets the project's own hooks, %s", (_name, transactionOptions) => {
  let booted: Booted;
  let payload: Payload;
  let editor: Record<string, string>;
  let editorId: number;
  let count = 0;

  const read = async (id: number, options: object = {}) =>
    (await payload.findByID({
      collection: "pages" as never,
      id,
      depth: 0,
      disableErrors: true,
      ...options,
    })) as unknown as Doc | null;
  const createPage = async (data: object = {}) => {
    count += 1;
    return (await payload.create({
      collection: "pages" as never,
      data: {
        title: "Page",
        label: "Label",
        slug: `page-${count}`,
        owner: editorId,
        tenant: "a",
        price: 10,
        tiers: [{ name: "Old" }],
        _status: "published",
        ...data,
      } as never,
    })) as unknown as Doc;
  };
  const createVariantOf = (page: Doc) =>
    createPage({ slug: `page-${page.id}--v`, _abVariantOf: page.id, _abPassPercentage: 10 });
  const patch = (id: number, body: object, query = "") =>
    booted.request(`/pages/${id}${query}`, json(body, editor, "PATCH"));
  const german = ({ id }: Doc) => ({ title: "Seite", label: "Etikett", slug: `seite-${id}` });
  const patchMany = async (ids: number[], body: object) => {
    const response = await booted.request(
      `/pages?where[id][in]=${ids.join(",")}`,
      json(body, editor, "PATCH")
    );
    return {
      status: response.status,
      ...((await response.json()) as { docs?: Doc[]; errors?: { id?: number }[] }),
    };
  };
  const servedOn = async (path: unknown, locale = "en") =>
    (await manifestOf(payload))?.[`/${locale}/${String(path)}`] ?? [];

  beforeAll(async () => {
    booted = await boot(transactionOptions);
    ({ payload } = booted);
    editorId = (await createUser(payload, "editor@test.local", ["editor"])).id as number;
    editor = await login(booted, "users", "editor@test.local");
  });

  afterEach(() => {
    beforePage = undefined;
    afterPage = undefined;
    afterArticle = undefined;
    isStrict = false;
  });

  afterAll(async () => {
    await booted?.cleanup();
  });

  it("keeps everything a hook did when it deletes the saved page", async () => {
    const page = await createPage();
    afterPage = async ({ doc, req }) => {
      if (doc.id !== page.id) return;
      await req.payload.create({
        collection: "articles" as never,
        data: { slug: "archived" } as never,
        req,
      });
      await req.payload.delete({ collection: "pages" as never, id: page.id, req });
    };
    expect((await patch(page.id, { title: "Archive me" })).status).toBe(200);
    expect(await read(page.id)).toBeNull();
    const { totalDocs } = await payload.count({
      collection: "articles" as never,
      where: { slug: { equals: "archived" } } as never,
    });
    expect(totalDocs).toBe(1);
  });

  it("takes a hook that saves a page and its variants", async () => {
    const page = await createPage();
    const variants = [await createVariantOf(page), await createVariantOf(page)];
    const ids = [variants[0]?.id, page.id, variants[1]?.id] as number[];
    afterArticle = async ({ req }) => {
      for (const id of ids) {
        await req.payload.update({
          collection: "pages" as never,
          id,
          data: { price: 77, title: `Page ${id}`, tiers: [{ name: "New" }] } as never,
          req,
        });
      }
    };
    const response = await booted.request("/articles", json({ slug: "price change" }, editor));
    expect(response.status).toBe(201);
    for (const id of ids) {
      expect(await read(id)).toMatchObject({
        price: 77,
        title: `Page ${id}`,
        tiers: [{ name: "New" }],
      });
    }
  });

  it("skips the approval of the workflows plugin for the variant only", async () => {
    const page = await createPage();
    const variant = await createVariantOf(page);
    const bypassOf: Record<number, unknown> = {};
    afterPage = ({ doc, req }) => {
      bypassOf[doc.id] = req.context.workflowBypass;
    };
    expect((await patch(page.id, { price: 55 })).status).toBe(200);
    expect(bypassOf).toEqual({ [page.id]: undefined, [variant.id]: [`pages:${variant.id}`] });
  });

  it("handles the other pages of a bulk update when one variant refuses its values", async () => {
    const [good, bad] = [await createPage(), await createPage()];
    const [goodVariant, badVariant] = [await createVariantOf(good), await createVariantOf(bad)];
    beforePage = ({ doc }) => {
      if (doc.id === badVariant.id) throw new APIError("Not this one", 400, null, true);
    };
    const { status, docs, errors } = await patchMany([bad.id, good.id], { price: 99 });
    expect(status).toBe(400);
    const prices = [await read(good.id), await read(goodVariant.id)].map((doc) => doc?.price);
    if (transactionOptions) {
      expect(prices).toEqual([10, 10]);
      return;
    }
    expect(prices).toEqual([99, 99]);
    expect(docs?.map(({ id }) => id)).toEqual([good.id]);
    expect(errors?.map(({ id }) => id)).toEqual([bad.id]);
  });

  it("updates the variant of a page whose own hook failed after the page was written", async () => {
    const page = await createPage();
    const variant = await createVariantOf(page);
    afterPage = ({ doc }) => {
      if (doc.id === page.id) throw new Error("revalidate failed");
    };
    const { errors } = await patchMany([page.id], { price: 55 });
    expect(errors).toHaveLength(1);
    const prices = [await read(page.id), await read(variant.id)].map((doc) => doc?.price);
    expect(prices).toEqual([55, 55]);
  });

  it("gives a variant its own slug in every locale and serves it there", async () => {
    const page = await createPage();
    await patch(page.id, german(page), "?locale=de");
    const response = await booted.request(
      "/ab/variants",
      json({ collection: "pages", id: page.id }, editor)
    );
    const { id, slug } = (await response.json()) as { id: number; slug: string };
    const slugs = (await read(id, { locale: "all" }))?.slug as Record<string, string>;
    expect(slugs.en).toBe(slug);
    expect(slugs.de).toMatch(new RegExp(`^seite-${page.id}--[0-9a-f]{6}$`, "u"));
    expect((await servedOn(`seite-${page.id}`, "de"))[0]?.bucket).toBe(slugs.de);
  });

  it("counts a variant in the trash", async () => {
    const [page, other] = [await createPage(), await createPage()];
    const variant = await createVariantOf(page);
    expect((await patch(variant.id, { deletedAt: new Date().toISOString() })).status).toBe(200);
    expect(await servedOn(page.slug)).toEqual([]);
    expect((await patch(page.id, { tenant: "b" })).status).toBe(400);
    expect((await patch(page.id, { _abVariantOf: other.id })).status).toBe(400);
    const restored = await patch(variant.id, { deletedAt: null }, "?trash=true");
    expect(restored.status).toBe(200);
    expect(await servedOn(page.slug)).toHaveLength(1);
  });

  it("keeps the slug of a variant when a hook builds every slug from the title", async () => {
    beforePage = ({ data }) => {
      if (data) data.slug = "from-the-title";
    };
    const page = await createPage();
    const created = await booted.request(
      "/ab/variants",
      json({ collection: "pages", id: page.id }, editor)
    );
    const { id, slug } = (await created.json()) as { id: number; slug: string };
    expect(slug).toMatch(/^from-the-title--[0-9a-f]{6}$/u);
    expect((await patch(id, { title: "New title" })).status).toBe(200);
    expect((await read(id))?.slug).toBe(slug);
    expect((await servedOn("from-the-title"))[0]?.bucket).toBe(slug);
  });

  it("lets a page under test be translated before and after its variant", async () => {
    const page = await createPage();
    const variant = await createVariantOf(page);
    expect((await patch(page.id, german(page), "?locale=de")).status).toBe(200);
    expect((await patch(page.id, { price: 11 }, "?locale=de")).status).toBe(200);
    expect((await read(variant.id))?.price).toBe(11);
    expect(await servedOn(`seite-${page.id}`, "de")).toEqual([]);
    expect((await patch(variant.id, { title: "Variante" }, "?locale=de")).status).toBe(200);
    const translated = await read(variant.id, { locale: "de", fallbackLocale: false });
    expect(translated).toMatchObject({ title: "Variante", label: "Etikett" });
    expect(translated?.slug).toMatch(new RegExp(`^seite-${page.id}--[0-9a-f]{6}$`, "u"));
    expect(await servedOn(`seite-${page.id}`, "de")).toHaveLength(1);
  });

  it("does not apply the split of a refused save", async () => {
    const page = await createPage();
    const variant = await createVariantOf(page);
    const admin = (await payload.find({ collection: "users", limit: 1 })).docs[0];
    const refused = await payload.update({
      collection: "pages" as never,
      where: { id: { equals: page.id } },
      data: { title: "", _abPendingPercentages: { [variant.id]: 55 } } as never,
      user: admin,
    });
    expect(refused.errors).toHaveLength(1);
    expect((await read(variant.id))?._abPassPercentage).toBe(10);
  });

  it("gives a variant new values after its own save was refused in the same request", async () => {
    const page = await createPage();
    const variant = await createVariantOf(page);
    afterArticle = async ({ req }) => {
      const update = (id: number, data: object) =>
        req.payload.update({ collection: "pages" as never, id, data: data as never, req });
      if (!transactionOptions) await update(variant.id, { title: "" }).catch(() => null);
      await update(page.id, { price: 72 });
    };
    expect((await booted.request("/articles", json({ slug: "import" }, editor))).status).toBe(201);
    expect((await read(variant.id))?.price).toBe(72);
  });

  it("finishes when the variants of two pages save each other's originals", async () => {
    const [first, second] = [await createPage(), await createPage()];
    const partnerOf = new Map([
      [(await createVariantOf(first)).id, second.id],
      [(await createVariantOf(second)).id, first.id],
    ]);
    const update = (req: PayloadRequest, id: number, data: object) =>
      req.payload.update({ collection: "pages" as never, id, data: data as never, req });
    afterPage = async ({ doc, req }) => {
      const partner = partnerOf.get(doc.id);
      partnerOf.delete(doc.id);
      if (partner) await update(req, partner, { title: "Linked" });
    };
    afterArticle = async ({ req }) => {
      await update(req, first.id, { price: 5 });
      await update(req, second.id, { price: 6 });
    };
    expect((await booted.request("/articles", json({ slug: "pair" }, editor))).status).toBe(201);
    expect([(await read(first.id))?.price, (await read(second.id))?.price]).toEqual([5, 6]);
  });

  it("deletes a page together with its variants in one bulk delete", async () => {
    const [page, other] = [await createPage(), await createPage()];
    const variants = [await createVariantOf(page), await createVariantOf(page)];
    const ids = [page, ...variants, other].map(({ id }) => id);
    const { errors } = await payload.delete({
      collection: "pages" as never,
      where: { id: { in: ids } },
    });
    expect(errors).toEqual([]);
    for (const id of ids) expect(await read(id)).toBeNull();
    expect(await servedOn(page.slug)).toEqual([]);
  });

  it("deletes a variant from the trash along with its original", async () => {
    const page = await createPage();
    const variant = await createVariantOf(page);
    await patch(variant.id, { deletedAt: new Date().toISOString() });
    await payload.delete({ collection: "pages" as never, id: page.id });
    expect(await read(variant.id, { trash: true })).toBeNull();
  });

  it("unpublishes a page whose variant has an unfinished draft", async () => {
    const page = await createPage();
    const variant = await createVariantOf(page);
    expect((await patch(variant.id, { title: "", _status: "draft" }, "?draft=true")).status).toBe(
      200
    );
    expect((await patch(page.id, { _status: "draft" })).status).toBe(200);
    expect((await read(variant.id))?._status).toBe("draft");
    expect(await servedOn(page.slug)).toEqual([]);
  });

  it("splits traffic from a locale the variant is not translated to", async () => {
    const page = await createPage();
    await patch(page.id, german(page), "?locale=de");
    const variant = await createVariantOf(page);
    const admin = (await payload.find({ collection: "users", limit: 1 })).docs[0];
    await payload.update({
      collection: "pages" as never,
      id: page.id,
      data: { _abPendingPercentages: { [variant.id]: 40 } } as never,
      locale: "de",
      user: admin,
    });
    expect((await read(variant.id))?._abPassPercentage).toBe(40);
  });

  it("publishes a row that is not translated yet, and a variant catches up later", async () => {
    const page = await createPage();
    const variant = await createVariantOf(page);
    await patch(page.id, german(page), "?locale=de");
    await patch(variant.id, { title: "Variante" }, "?locale=de");
    expect((await patch(page.id, { plans: [{ name: "A" }, { name: "B" }] })).status).toBe(200);
    expect((await read(variant.id))?.plans).toMatchObject([{ name: "A" }, { name: "B" }]);
    const rows = (await read(page.id))?.plans as { id: string }[];
    const inGerman = rows.map(({ id }, index) => ({ id, name: `Stufe ${index}` }));
    expect((await patch(page.id, { plans: inGerman }, "?locale=de")).status).toBe(200);
    const [english, translated] = [
      await read(variant.id),
      await read(variant.id, { locale: "de" }),
    ];
    expect(english?.plans).toMatchObject([{ name: "A" }, { name: "B" }]);
    expect(translated?.plans).toMatchObject([{ name: "Stufe 0" }, { name: "Stufe 1" }]);
    await patch(page.id, { plans: [] });
    expect((await read(variant.id))?.plans).toEqual([]);
  });

  it("saves a page while the project's rules cannot handle its untranslated variant", async () => {
    const page = await createPage();
    const variant = await createVariantOf(page);
    const source = await payload.create({
      collection: "articles" as never,
      data: { slug: "source" } as never,
    });
    isStrict = true;
    const body = { ...german(page), source: (source as Doc).id, author: "Ada" };
    expect((await patch(page.id, body, "?locale=de")).status).toBe(200);
    expect(await read(page.id, { locale: "de" })).toMatchObject({ title: "Seite", author: "Ada" });
    expect((await read(variant.id, { locale: "de" }))?.slug).toMatch(
      new RegExp(`^seite-${page.id}--`, "u")
    );
    expect(await servedOn(page.slug)).toHaveLength(1);
  });

  it("keeps the own slug of variants in a locale that is only started", async () => {
    const page = await createPage();
    await patch(page.id, { slug: `anfang-${page.id}`, _status: "draft" }, "?locale=de&draft=true");
    await patch(page.id, { _status: "published" });
    const variants = [await createVariantOf(page), await createVariantOf(page)];
    expect((await patch(page.id, { price: 20 })).status).toBe(200);
    for (const { id } of variants) {
      const inGerman = await read(id, { locale: "de" });
      expect(inGerman?.price).toBe(20);
      expect(inGerman?.slug).toMatch(new RegExp(`^anfang-${page.id}--`, "u"));
    }
  });
});
