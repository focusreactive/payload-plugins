import { rmSync } from "node:fs";

import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import {
  APIError,
  buildConfig,
  type CollectionAfterChangeHook,
  type CollectionBeforeChangeHook,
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
type Page = { doc: Doc; req: PayloadRequest };

let beforePage: ((page: Page) => unknown) | undefined;
let afterPage: ((page: Page) => unknown) | undefined;
let afterArticle: ((page: Page) => unknown) | undefined;

const beforeChange: CollectionBeforeChangeHook = async ({ data, originalDoc, req }) => {
  await beforePage?.({ doc: { ...originalDoc, ...data }, req });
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
            ...collection.fields.filter((field) => !("name" in field && field.name === "slug")),
            { name: "slug", type: "text", localized: true },
            { name: "price", type: "number" },
            {
              name: "tiers",
              type: "array",
              fields: [{ name: "name", type: "text", localized: true }],
            },
          ],
          hooks: { beforeChange: [beforeChange], afterChange: [afterChange] },
        };
      }),
      plugins: [
        abTestingPlugin({
          ...abOptions,
          collections: {
            pages: {
              ...abOptions.collections.pages,
              inheritedFields: { price: "readOnly", tiers: "readOnly" },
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

  it("takes a hook that saves a page and its variant side by side", async () => {
    const page = await createPage();
    const variants = [await createVariantOf(page), await createVariantOf(page)];
    const ids = [variants[0]?.id, page.id, variants[1]?.id] as number[];
    afterArticle = ({ req }) =>
      Promise.all(
        ids.map((id) =>
          req.payload.update({
            collection: "pages" as never,
            id,
            data: { price: 77, title: `Page ${id}`, tiers: [{ name: "New" }] } as never,
            req,
          })
        )
      );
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
    await patch(page.id, { slug: `seite-${page.id}` }, "?locale=de");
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
});
