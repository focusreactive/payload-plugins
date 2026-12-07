import { createHash } from "node:crypto";
import type { ResolvedPagesConfig } from "../../config/resolvePagesConfig";
import type { Lookup } from "../../types/lookup";
import { userKeyOf } from "../../utils/access/userKey";
import { createBoundedCache } from "../cache/boundedCache";
import type { PageFilterContext } from "./types";
import { getExistingPageRefs } from "./getExistingPageRefs";
import { type PageLabel, resolvePageLabels } from "./resolvePageLabels";
import { setActiveExistingRefs } from "./activeRefsHolder";

const TTL_MS = 60_000;
// No ref would switch the queries to the whole property; a ref no page has matches nothing instead.
const NO_READABLE_PAGE = "-";

// Per user: what a user may read decides which pages they see and what the pages are called.
const existingRefs = createBoundedCache<Set<string>>({ ttlMs: TTL_MS, maxEntries: 500 });
const pageLabels = createBoundedCache<Map<string, PageLabel>>({ ttlMs: TTL_MS, maxEntries: 2000 });

export function __clearPageFilterCaches(): void {
  existingRefs.clear();
  pageLabels.clear();
}

const digest = (parts: string[]) => createHash("sha256").update(parts.join("\n")).digest("hex");

export async function buildPageFilterContext(
  lookup: Lookup,
  config: ResolvedPagesConfig | null
): Promise<PageFilterContext | null> {
  if (!config) return null;

  const key =
    userKeyOf(lookup.req) +
    "|" +
    config.collections.map((c) => `${c.slug}:${c.publishedOnly}`).join(",") +
    "|" +
    config.syntheticRefs.join(",");
  const refs = await existingRefs.load(key, () => getExistingPageRefs(lookup, config));
  const refList = refs.size > 0 ? [...refs] : [NO_READABLE_PAGE];

  setActiveExistingRefs(refList);

  const resolveLabels = (wanted: string[]) =>
    pageLabels.load(`${key}|${digest([...new Set(wanted)].sort())}`, () =>
      resolvePageLabels(lookup, config, wanted)
    );

  return {
    refs: refList,
    pageRefDim: config.dimensions.pageRef,
    contentLocaleDim: config.dimensions.contentLocale,
    resolveLabels,
  };
}
