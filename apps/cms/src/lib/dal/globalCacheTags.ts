import { revalidateScopedTag } from "@/lib/utils/scopedCache";
import type { Locale } from "@/lib/types";

export type GlobalSlug = "site-settings";

export function formatGlobalCacheTag(collection: GlobalSlug, locale?: Locale): string {
  return `${collection}${locale ? `_${locale}` : ""}`;
}

export function revalidateGlobalTags(params: { collection: GlobalSlug; locale: Locale }): void {
  const { collection, locale } = params;
  revalidateScopedTag(formatGlobalCacheTag(collection));
  revalidateScopedTag(formatGlobalCacheTag(collection, locale));
}
