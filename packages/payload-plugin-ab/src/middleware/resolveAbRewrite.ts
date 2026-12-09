import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import type { ResolveAbRewriteConfig } from "./types";
import { pickWeightedBucket } from "./utils/pickWeightedBucket";
import { pickUniformBucket } from "./utils/pickUniformBucket";
import { DEFAULT_VISITOR_ID_COOKIE_NAME } from "../cookie/constants";
import { defaultGetExpCookieName } from "../cookie/utils/defaultGetExpCookieName";
import { DEFAULT_RESERVED_PATH_PREFIXES, usableVariants } from "./utils/usableVariants";

const NEXT_PREVIEW_COOKIES = ["__prerender_bypass", "__next_preview_data"];

const DEFAULT_BUCKET_COOKIE_PREFIX = "payload_ab_bucket";
const DEFAULT_VISITOR_MAX_AGE = 60 * 60 * 24 * 365;
const DEFAULT_EXP_MAX_AGE = 60 * 60 * 24 * 90;

const RESERVED_NAME_CHARS = /[!'()*]/gu;

const cookieSafe = (segment: string) =>
  encodeURIComponent(segment).replace(
    RESERVED_NAME_CHARS,
    (char) => `%${(char.codePointAt(0) ?? 0).toString(16).toUpperCase()}`
  );

const bucketOf = (variant: { bucket: string }) => variant.bucket;
const shareOf = (variant: { passPercentage?: number }) => variant.passPercentage ?? 0;

export function createResolveAbRewrite<TVariantData extends object>(
  config: ResolveAbRewriteConfig<TVariantData>
) {
  const {
    storage,
    getBucket,
    getRewritePath,
    getPassPercentage,
    cookies: cookieConfig = {},
    reservedPathPrefixes = DEFAULT_RESERVED_PATH_PREFIXES,
  } = config;

  const {
    bucketCookiePrefix = DEFAULT_BUCKET_COOKIE_PREFIX,
    visitorIdCookieName = DEFAULT_VISITOR_ID_COOKIE_NAME,
    getExpCookieName = defaultGetExpCookieName,
    visitorIdMaxAge = DEFAULT_VISITOR_MAX_AGE,
    expCookieMaxAge = DEFAULT_EXP_MAX_AGE,
    bucketCookieMaxAge = expCookieMaxAge,
  } = cookieConfig;

  return async function resolveAbRewrite(
    request: NextRequest,
    /** The URL pathname visible to the user (used as bucket cookie key). */
    visiblePathname: string,
    /** The manifest key to look up — typically the internal rewrite path. */
    manifestKey: string,
    /** Path to rewrite to when no variant is selected ('original' bucket). */
    originalRewritePath: string
  ): Promise<NextResponse | null> {
    if (NEXT_PREVIEW_COOKIES.some((name) => request.cookies.has(name))) return null;

    const stored = await storage.read(manifestKey).catch(() => null);
    const variants = usableVariants(stored, {
      getBucket,
      getRewritePath,
      getPassPercentage,
      reservedPathPrefixes,
    });
    if (variants.length === 0) return null;

    const bucketCookieName = `${bucketCookiePrefix}_${manifestKey.replace(/^\//, "").split("/").map(cookieSafe).join("_")}`;
    const cookieOptions = (maxAge: number) => ({
      path: "/",
      sameSite: "lax" as const,
      secure: request.nextUrl.protocol === "https:",
      maxAge,
    });
    const existingBucket = request.cookies.get(bucketCookieName)?.value;

    const existingVisitorId = request.cookies.get(visitorIdCookieName)?.value;
    const visitorId = existingVisitorId ?? crypto.randomUUID();

    const expCookieName = getExpCookieName(manifestKey);

    const isLiveBucket = (value: string | undefined): value is string =>
      value === "original" || variants.some((v) => v.bucket === value);

    const savedBucket = [existingBucket, request.cookies.get(expCookieName)?.value].find(
      isLiveBucket
    );
    const bucket =
      savedBucket ??
      (getPassPercentage
        ? pickWeightedBucket(variants, bucketOf, shareOf)
        : pickUniformBucket(variants, bucketOf));

    if (bucket === "original" && existingBucket === "original") return null;

    const match = variants.find((v) => v.bucket === bucket);
    const url = request.nextUrl.clone();
    url.pathname = match ? match.rewritePath : originalRewritePath;
    const res = NextResponse.rewrite(url);

    if (existingBucket !== bucket) {
      res.cookies.set(bucketCookieName, bucket, cookieOptions(bucketCookieMaxAge));
    }

    if (!existingVisitorId) {
      res.cookies.set(visitorIdCookieName, visitorId, cookieOptions(visitorIdMaxAge));
    }

    if (!savedBucket) {
      res.cookies.set(expCookieName, bucket, cookieOptions(expCookieMaxAge));
    }

    return res;
  };
}
