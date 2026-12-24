import { getPayload, type Payload } from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import config from "@/payload.config";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: <T>(load: T) => load,
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ delete: vi.fn(), get: () => undefined }),
  draftMode: async () => ({ disable: vi.fn(), enable: vi.fn(), isEnabled: false }),
  headers: async () => new Headers(),
}));

vi.mock("@/lib/search/generateEmbedding", () => ({
  generateEmbedding: async () => Array.from({ length: 1536 }, (_, index) => (index === 0 ? 1 : 0)),
}));

let payload: Payload;
const createdIds: number[] = [];

const publish = async (title: string, extra: Record<string, unknown> = {}) => {
  const doc = await payload.create({
    collection: "page",
    data: {
      _status: "published",
      blocks: [{ blockType: "rawHtml", html: "<p>x</p>" }],
      title,
      ...extra,
    } as never,
    depth: 0,
    draft: false,
  });
  createdIds.unshift(doc.id);
  return doc;
};

describe("the sitemap and A/B variants", { timeout: 60_000 }, () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config });
  });

  afterAll(async () => {
    for (const id of createdIds) {
      await payload.delete({ collection: "page", id });
    }
  });

  it("lists the original page and leaves out its variant", async () => {
    const stamp = Date.now();
    const original = await publish(`Variant sitemap ${stamp}`);
    const variant = await publish(`Variant sitemap ${stamp} B`, { _abVariantOf: original.id });

    const { default: sitemap } = await import("@/app/sitemap");
    const urls = (await sitemap()).map((entry) => entry.url);

    expect(urls.some((url) => url.endsWith(`/${original.slug}`))).toBe(true);
    expect(urls.some((url) => url.endsWith(`/${variant.slug}`))).toBe(false);
  });
});
