// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { revalidateTag } = vi.hoisted(() => ({ revalidateTag: vi.fn() }));
vi.mock("next/cache", () => ({ revalidateTag, unstable_cache: vi.fn() }));
vi.mock("next/server", () => ({ after: vi.fn() }));

const { POST } = await import("@/app/(frontend)/next/revalidate/route");
const { scopeCacheTag } = await import("@/lib/utils/scopedCache");
const { MAX_REVALIDATED_TAGS } = await import("@/lib/utils/websiteCache");

const SECRET = "integration-revalidate-secret";

const post = async (
  body: unknown,
  headers: Record<string, string> = {
    authorization: `Bearer ${SECRET}`,
    "content-type": "application/json",
  },
  declaredLength?: string | null
) => {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  const length = declaredLength === undefined ? String(Buffer.byteLength(text)) : declaredLength;
  return (
    await POST(
      new Request("http://website.test/next/revalidate", {
        body: text,
        headers: { ...headers, ...(length !== null && { "content-length": length }) },
        method: "POST",
      })
    )
  ).status;
};

const oneTag = { tags: [{ tag: "page_/about_en" }] };

describe("the Website's revalidate route", () => {
  beforeEach(() => {
    vi.stubEnv("APP_CONTOUR", "website");
    vi.stubEnv("WEBSITE_REVALIDATE_SECRET", SECRET);
    vi.stubEnv("WEBSITE_URL", "");
    revalidateTag.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("revalidates the tags of the CMS under this deployment's cache scope", async () => {
    const status = await post({
      tags: [{ expireNow: true, tag: "page_/about_en" }, { tag: "sitemap" }],
    });

    expect(status).toBe(204);
    expect(revalidateTag.mock.calls).toEqual([
      [scopeCacheTag("page_/about_en"), { expire: 0 }],
      [scopeCacheTag("sitemap"), "max"],
    ]);
  });

  it("does not exist on the CMS contour or without a secret", async () => {
    vi.stubEnv("APP_CONTOUR", "");
    expect(await post(oneTag)).toBe(404);

    vi.stubEnv("APP_CONTOUR", "website");
    vi.stubEnv("WEBSITE_REVALIDATE_SECRET", "");
    expect(
      await post(oneTag, { authorization: "Bearer ", "content-type": "application/json" })
    ).toBe(404);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("refuses a missing, wrong or differently framed secret", async () => {
    const json = { "content-type": "application/json" };
    for (const authorization of [undefined, "", `Bearer ${SECRET}x`, `bearer ${SECRET}`, SECRET]) {
      const headers = authorization === undefined ? json : { ...json, authorization };
      expect(await post(oneTag, headers), String(authorization)).toBe(401);
    }
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("refuses a body that is not JSON, too large or not a list of tags", async () => {
    const authorization = `Bearer ${SECRET}`;
    expect(await post(oneTag, { authorization, "content-type": "text/plain" })).toBe(415);
    expect(await post("{not json")).toBe(400);
    expect(await post({ tags: [{ tag: "x".repeat(70_000) }] })).toBe(413);
    expect(await post(oneTag, undefined, null)).toBe(413);
    expect(await post({ tags: [{ tag: "x".repeat(70_000) }] }, undefined, "10")).toBe(413);

    const tooMany = Array.from({ length: MAX_REVALIDATED_TAGS + 1 }, (_, index) => ({
      tag: `t${index}`,
    }));
    for (const body of [
      null,
      {},
      { tags: [] },
      { tags: "sitemap" },
      { tags: ["sitemap"] },
      { tags: [{ tag: "" }] },
      { tags: [{ tag: 1 }] },
      { tags: [{ tag: "x".repeat(301) }] },
      { tags: [{ tag: "ok" }, null] },
      { tags: tooMany },
    ]) {
      expect(await post(body), JSON.stringify(body).slice(0, 60)).toBe(400);
    }
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
