import { AB_MAX_VARIANT_TOTAL } from "../../constants";
import { isValidPercentage } from "../../utils/percentage";

export const DEFAULT_RESERVED_PATH_PREFIXES = ["/api", "/admin", "/_next"];

const MAX_PATH_LENGTH = 2048;
const MAX_BUCKET_LENGTH = 200;
const UNSAFE_PATH = /[\\?#\s]|%(?:2f|5c|2e)|(?:^|\/)\.\.?(?:\/|$)/iu;

const decodeOnce = (path: string) => {
  try {
    return decodeURIComponent(path);
  } catch {
    return null;
  }
};

export const isSafeRewritePath = (path: unknown, reservedPrefixes: readonly string[]) => {
  if (
    typeof path !== "string" ||
    path.length > MAX_PATH_LENGTH ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    UNSAFE_PATH.test(path)
  ) {
    return false;
  }
  const decoded = decodeOnce(path);
  if (decoded === null) return false;
  const lower = decoded.toLowerCase();
  return !reservedPrefixes.some((prefix) => {
    const reserved = prefix.toLowerCase().replace(/\/+$/u, "");
    return lower === reserved || lower.startsWith(`${reserved}/`);
  });
};

export interface UsableVariant<TVariantData> {
  variant: TVariantData;
  bucket: string;
  rewritePath: string;
  passPercentage?: number;
}

interface Getters<TVariantData> {
  getBucket: (variant: TVariantData) => string;
  getRewritePath: (variant: TVariantData) => string;
  getPassPercentage?: (variant: TVariantData) => number;
  reservedPathPrefixes: readonly string[];
}

const read = <TVariantData, R>(variant: TVariantData, getter: (variant: TVariantData) => R) => {
  try {
    return getter(variant);
  } catch {
    return undefined;
  }
};

/** The manifest is data from storage, not code: keep only variants whose bucket, path and share are sound. */
export function usableVariants<TVariantData>(
  variants: unknown,
  { getBucket, getRewritePath, getPassPercentage, reservedPathPrefixes }: Getters<TVariantData>
): UsableVariant<TVariantData>[] {
  if (!Array.isArray(variants)) return [];
  const usable: UsableVariant<TVariantData>[] = [];
  const buckets = new Set<string>(["original"]);

  for (const variant of variants.slice(0, AB_MAX_VARIANT_TOTAL) as TVariantData[]) {
    if (typeof variant !== "object" || variant === null || Array.isArray(variant)) continue;
    const bucket = read(variant, getBucket);
    const rewritePath = read(variant, getRewritePath);
    const passPercentage = getPassPercentage ? read(variant, getPassPercentage) : undefined;
    if (
      typeof bucket !== "string" ||
      bucket.length === 0 ||
      bucket.length > MAX_BUCKET_LENGTH ||
      buckets.has(bucket) ||
      !isSafeRewritePath(rewritePath, reservedPathPrefixes) ||
      (getPassPercentage && !isValidPercentage(passPercentage))
    ) {
      continue;
    }
    buckets.add(bucket);
    usable.push({ variant, bucket, rewritePath: rewritePath as string, passPercentage });
  }

  const total = usable.reduce((sum, entry) => sum + (entry.passPercentage ?? 0), 0);
  return total > AB_MAX_VARIANT_TOTAL ? [] : usable;
}
