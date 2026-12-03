import type { CollectionConfig, Config } from "payload";
import { afterAll, beforeAll, expect, it } from "vitest";

import { census, withAccessPolicy } from "../../src";
import {
  bootFixture,
  type Booted,
  buildFixtureConfig,
  policy,
  temporaryDirectory,
} from "../support/fixture";

const withOptionalCoreEndpoints = (config: Config): Config => ({
  ...config,
  collections: (config.collections ?? []).map(
    (collection): CollectionConfig =>
      collection.slug === "users"
        ? { ...collection, auth: { useAPIKey: { reveal: true } } }
        : collection.slug === "pages"
          ? { ...collection, orderable: true }
          : collection
  ),
});

let booted: Booted;

beforeAll(async () => {
  booted = await bootFixture({ extend: withOptionalCoreEndpoints });
});

afterAll(async () => {
  await booted?.cleanup();
});

it("counts the endpoints Payload adds for optional features as core", () => {
  const origin = (path: string) =>
    census(booted.payload).endpoints.find((endpoint) => endpoint.path === path)?.origin;
  expect(origin("/:id/api-key/reveal")).toBe("core");
  expect(origin("/reorder")).toBe("core");
});

it("does not count an endpoint at the same place with another handler as core", async () => {
  const config = withAccessPolicy(
    policy,
    buildFixtureConfig(temporaryDirectory(), {
      extend: (base) => ({
        ...base,
        endpoints: [
          ...(base.endpoints ?? []),
          { method: "post", path: "/reorder", handler: () => Response.json({ reordered: true }) },
        ],
        collections: (base.collections ?? []).map((collection) =>
          collection.slug === "users"
            ? {
                ...collection,
                endpoints: [
                  {
                    method: "post",
                    path: "/:id/api-key/reveal",
                    handler: () => Response.json({ apiKey: "copied" }),
                  },
                ],
              }
            : collection
        ),
      }),
    })
  );
  await expect(config).rejects.toThrow(
    /- POST \/reorder: not made by the guard[\s\S]*- POST \/:id\/api-key\/reveal on the collection users: custom collection endpoints are not allowed/u
  );
});
