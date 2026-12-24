import type { Config } from "payload";
import { afterAll, beforeAll, expect, it } from "vitest";

import { bootFixture, type Booted, createUser, isAdmin, login, policy } from "../support/fixture";

const withHeroBlock = (config: Config): Config => ({
  ...config,
  blocks: [
    {
      slug: "hero",
      fields: [
        { name: "heading", type: "text" },
        { name: "secret", type: "text" },
      ],
    },
  ],
  collections: (config.collections ?? []).map((collection) =>
    collection.slug === "pages"
      ? {
          ...collection,
          fields: [
            ...collection.fields,
            { name: "layout", type: "blocks", blockReferences: ["hero"] as never, blocks: [] },
          ],
        }
      : collection
  ),
});

let booted: Booted;

beforeAll(async () => {
  booted = await bootFixture({
    extend: withHeroBlock,
    policy: {
      ...policy,
      collections: {
        ...policy.collections,
        pages: { ...policy.collections.pages, fields: { "layout.hero.secret": { read: isAdmin } } },
      },
    },
  });
});

afterAll(async () => {
  await booted?.cleanup();
});

it("applies field access to a field inside a block referenced by slug", async () => {
  const { payload } = booted;
  await createUser(payload, "admin@test.local", ["admin"]);
  const viewer = await createUser(payload, "viewer@test.local", ["viewer"]);
  const page = await payload.create({
    collection: "pages",
    data: {
      title: "With a hero",
      owner: viewer.id as number,
      layout: [{ blockType: "hero", heading: "Hello", secret: "block secret" }],
    } as never,
    overrideAccess: true,
  });
  const read = async (email: string) => {
    const response = await booted.request(`/pages/${page.id}`, {
      headers: await login(booted, "users", email),
    });
    return ((await response.json()) as { layout?: Record<string, unknown>[] }).layout?.[0];
  };
  expect(await read("admin@test.local")).toMatchObject({
    heading: "Hello",
    secret: "block secret",
  });
  const hidden = await read("viewer@test.local");
  expect(hidden).toMatchObject({ heading: "Hello" });
  expect(hidden?.secret).toBeUndefined();
});
