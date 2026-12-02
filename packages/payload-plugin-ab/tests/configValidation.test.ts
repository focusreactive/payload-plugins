import { gate } from "@focus-reactive/payload-plugin-guard";
import type { Config } from "payload";
import { afterEach, describe, expect, it, vi } from "vitest";

import { payloadGlobalAdapter } from "../src/adapters/payloadGlobal";
import { vercelEdgeAdapter } from "../src/adapters/vercelEdge";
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

  it("finds the slug field inside a row", async () => {
    const config = await apply({ collections: { posts: { generatePath } } });
    expect(config.endpoints?.map((endpoint) => endpoint.path)).toEqual([
      "/ab/capabilities",
      "/ab/variants",
    ]);
  });

  it("registers only its own collection and global when disabled", async () => {
    const config = await apply({ enabled: false, collections: { pages: { generatePath } } });
    expect(config.collections?.map((collection) => collection.slug)).toEqual([
      "pages",
      "media",
      "users",
      "notes",
      "posts",
      "ab-experiments",
    ]);
    expect(config.globals?.map((global) => global.slug)).toEqual(["_abManifest"]);
    expect(config.endpoints?.map((endpoint) => endpoint.path)).toEqual(["/ab/capabilities"]);
  });
});

describe("vercelEdgeAdapter validation", () => {
  it("warns when env-derived fields are empty", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vercelEdgeAdapter({ configID: "", configURL: "", vercelRestAPIAccessToken: "" });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("vercelEdgeAdapter"));
  });
});
