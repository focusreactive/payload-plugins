import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createResolveAbRewrite } from "../../src/middleware/resolveAbRewrite";
import type { ResolveAbRewriteCookieConfig } from "../../src/middleware/types";

interface Variant {
  bucket: string;
  passPercentage: number;
  rewritePath: string;
}

const PAGE = "/every-view";
const BUCKET_COOKIE = "payload_ab_bucket_every-view";
const EXP_COOKIE = "exp_every-view";
const NINETY_DAYS = 60 * 60 * 24 * 90;

const variantB: Variant = {
  bucket: "every-view--b",
  passPercentage: 99,
  rewritePath: "/next/every-view--b",
};

function resolve(variants: unknown, cookie: string, cookies: ResolveAbRewriteCookieConfig = {}) {
  const resolveAbRewrite = createResolveAbRewrite<Variant>({
    cookies: { getExpCookieName: (key) => `exp_${key.replace(/^\//u, "")}`, ...cookies },
    getBucket: (v) => v.bucket,
    getPassPercentage: (v) => v.passPercentage,
    getRewritePath: (v) => v.rewritePath,
    storage: { read: async () => variants as Variant[] },
  });
  const request = new NextRequest(`https://example.com${PAGE}`, { headers: { cookie } });

  return resolveAbRewrite(request, PAGE, PAGE, "/next/every-view");
}

const rewriteTarget = (res: Response | null) =>
  new URL(res?.headers.get("x-middleware-rewrite") ?? "").pathname;

beforeEach(() => {
  vi.spyOn(Math, "random").mockReturnValue(0);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("resolveAbRewrite", () => {
  it.each(["__prerender_bypass", "__next_preview_data"])(
    "does not bucket or rewrite a request in Next.js preview (%s cookie)",
    async (name) => {
      const res = await resolve([variantB], `${name}=abc; ${BUCKET_COOKIE}=every-view--b`);

      expect(res).toBeNull();
    }
  );

  it("keeps the bucket cookie across browser sessions", async () => {
    const res = await resolve([variantB], "");

    expect(res?.cookies.get(BUCKET_COOKIE)).toMatchObject({
      maxAge: NINETY_DAYS,
      value: "every-view--b",
    });
  });

  it("uses bucketCookieMaxAge for the bucket cookie lifetime", async () => {
    const res = await resolve([variantB], "", { bucketCookieMaxAge: 3600 });

    expect(res?.cookies.get(BUCKET_COOKIE)?.maxAge).toBe(3600);
  });

  it("restores the variant from the exp cookie when the bucket cookie is gone", async () => {
    const res = await resolve([variantB], `ab_visitor_id=v1; ${EXP_COOKIE}=original`);

    expect(rewriteTarget(res)).toBe("/next/every-view");
    expect(res?.cookies.get(BUCKET_COOKIE)).toMatchObject({
      maxAge: NINETY_DAYS,
      value: "original",
    });
    expect(res?.cookies.get(EXP_COOKIE)).toBeUndefined();
  });

  it("draws a new variant when the saved bucket no longer exists", async () => {
    const res = await resolve(
      [variantB],
      `ab_visitor_id=v1; ${BUCKET_COOKIE}=every-view--gone; ${EXP_COOKIE}=every-view--gone`
    );

    expect(rewriteTarget(res)).toBe("/next/every-view--b");
    expect(res?.cookies.get(BUCKET_COOKIE)?.value).toBe("every-view--b");
    expect(res?.cookies.get(EXP_COOKIE)?.value).toBe("every-view--b");
  });

  it("sets no cookies for a returning visitor whose bucket is still live", async () => {
    const res = await resolve([variantB], `ab_visitor_id=v1; ${BUCKET_COOKIE}=every-view--b`);

    expect(rewriteTarget(res)).toBe("/next/every-view--b");
    expect(res?.headers.get("set-cookie")).toBeNull();
  });
});

describe("resolveAbRewrite cookies", () => {
  const resolveKey = (key: string, cookie = "", url = `https://example.com${PAGE}`) => {
    const resolveAbRewrite = createResolveAbRewrite<Variant>({
      getBucket: (v) => v.bucket,
      getPassPercentage: (v) => v.passPercentage,
      getRewritePath: (v) => v.rewritePath,
      storage: { read: async () => [variantB] },
    });
    return resolveAbRewrite(new NextRequest(url, { headers: { cookie } }), PAGE, key, "/next/x");
  };

  it("builds the bucket cookie name from an encoded manifest key", async () => {
    const res = await resolveKey("/en/a b;c=d(e)");

    expect(res?.cookies.get("payload_ab_bucket_en_a%20b%3Bc%3Dd%28e%29")).toBeDefined();
  });

  it("keeps the bucket cookie name of an ordinary key", async () => {
    const res = await resolveKey("/en/about");

    expect(res?.cookies.get("payload_ab_bucket_en_about")).toBeDefined();
  });

  it("marks cookies secure on https and not on http", async () => {
    const secure = await resolveKey("/en/about");
    const plain = await resolveKey("/en/about", "", "http://localhost/every-view");

    expect(secure?.cookies.get("payload_ab_bucket_en_about")?.secure).toBe(true);
    expect(secure?.cookies.get("ab_visitor_id")?.secure).toBe(true);
    expect(plain?.cookies.get("payload_ab_bucket_en_about")?.secure).toBeFalsy();
  });
});

describe("resolveAbRewrite with a manifest it cannot trust", () => {
  const withVariant = (override: Partial<Variant>) => [{ ...variantB, ...override }];

  it.each([
    ["the API", "/api/users"],
    ["the admin", "/admin/collections/users"],
    ["framework files", "/_next/static/chunk.js"],
    ["a reserved prefix in another case", "/API/users"],
    ["a reserved prefix with an encoded letter", "/%61pi/users"],
    ["a reserved prefix with an encoded admin letter", "/%41dmin/collections"],
    ["a malformed escape", "/blog/%zz"],
    ["an absolute URL", "https://evil.example/landing"],
    ["a protocol-relative URL", "//evil.example/landing"],
    ["a backslash path", "/\\evil.example"],
    ["a dot segment", "/blog/../api/users"],
    ["an encoded slash", "/blog%2f..%2fapi"],
    ["a query string", "/landing?next=/admin"],
    ["no leading slash", "landing"],
    ["a non-string", 42],
  ])("ignores a rewrite to %s", async (_label, rewritePath) => {
    const res = await resolve(withVariant({ rewritePath: rewritePath as string }), "");
    expect(res).toBeNull();
  });

  it.each([
    ["100", 100],
    ["more than 100", 250],
    ["0", 0],
    ["a negative number", -50],
    ["a fraction", 2.5],
    ["a string", "50"],
  ])("ignores a variant with a share of %s", async (_label, passPercentage) => {
    const res = await resolve(withVariant({ passPercentage: passPercentage as number }), "");
    expect(res).toBeNull();
  });

  it("ignores the whole experiment when the variants add up to more than 99", async () => {
    const res = await resolve(
      [
        { ...variantB, passPercentage: 60 },
        { bucket: "every-view--c", passPercentage: 60, rewritePath: "/next/every-view--c" },
      ],
      ""
    );
    expect(res).toBeNull();
  });

  it("keeps the sound variants and drops the rest", async () => {
    const res = await resolve(
      [
        { bucket: "original", passPercentage: 50, rewritePath: "/next/fake-original" },
        { bucket: "every-view--x", passPercentage: 50, rewritePath: "/api/users" },
        null,
        "not an object",
        { ...variantB, extra: "ignored" },
      ],
      ""
    );
    expect(rewriteTarget(res)).toBe("/next/every-view--b");
  });

  it("accepts extra reserved prefixes from the project", async () => {
    const resolveAbRewrite = createResolveAbRewrite<Variant>({
      getBucket: (v) => v.bucket,
      getPassPercentage: (v) => v.passPercentage,
      getRewritePath: (v) => v.rewritePath,
      reservedPathPrefixes: ["/api", "/admin", "/_next", "/next/preview"],
      storage: { read: async () => [{ ...variantB, rewritePath: "/next/preview/secret" }] },
    });
    const res = await resolveAbRewrite(
      new NextRequest(`https://example.com${PAGE}`),
      PAGE,
      PAGE,
      "/next/every-view"
    );
    expect(res).toBeNull();
  });

  it("ignores a manifest that is not a list", async () => {
    expect(await resolve({ bucket: "every-view--b" }, "")).toBeNull();
  });
});
