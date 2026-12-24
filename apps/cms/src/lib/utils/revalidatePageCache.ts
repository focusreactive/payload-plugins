import type { Payload } from "payload";

import type { Page } from "@/payload-types";

import type { Locale } from "../types";
import { getPathFromBreadcrumbs } from "../utils/path/getPathFromBreadcrumbs";
import { cacheTag } from "./cacheTags";
import { revalidateScopedTag } from "./scopedCache";

export function revalidatePageCache(params: {
  doc: Pick<Page, "breadcrumbs" | "slug">;
  locales: readonly Locale[];
  payload: Payload;
}): void {
  const path = getPathFromBreadcrumbs(params.doc.breadcrumbs) ?? "home";
  params.payload.logger?.info?.(`Revalidating page with slug: ${params.doc.slug}`);
  for (const locale of params.locales) {
    revalidateScopedTag(cacheTag({ locale, path, type: "page" }));
  }
  revalidateScopedTag(cacheTag({ type: "sitemap" }));
}

export function revalidateAllPagePaths(payload: Payload): void {
  payload.logger?.info?.("Revalidating every cached page path");
  revalidateScopedTag(cacheTag({ type: "pagePaths" }));
  revalidateScopedTag(cacheTag({ type: "sitemap" }));
}
