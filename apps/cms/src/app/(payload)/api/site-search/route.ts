import config from "@payload-config";
import { GuardError, route } from "@focus-reactive/payload-plugin-guard";

import { siteReader } from "@/access.policy";
import { BLOG_CONFIG } from "@/lib/config/blog";
import { ALL_LOCALES } from "@/lib/config/i18n";
import { capSearchQuery } from "@/lib/search/searchLimits";
import { rankDocumentsInDatabase, rankPostsInDatabase } from "@/lib/search/semanticRanking";
import type { SearchCollection } from "@/lib/search/types";
import type { Locale } from "@/lib/types";

const MAX_LIMIT = 50;
const MAX_OFFSET = 10_000;
const MAX_CATEGORY_LENGTH = 100;
const SLUG_OF = { page: "page", post: BLOG_CONFIG.collection } as const satisfies Record<
  SearchCollection,
  string
>;

const wholeNumber = (value: unknown, fallback: number, max: number) => {
  if (value === undefined) {
    return fallback;
  }
  const parsed = typeof value === "string" && /^\d+$/u.test(value) ? Number(value) : Number.NaN;
  if (!(parsed <= max)) {
    throw new GuardError(400, "Invalid paging");
  }
  return parsed;
};

const parse = (raw: unknown) => {
  const { category, kind, limit, locale, offset, q } = raw as Record<string, unknown>;
  const query = capSearchQuery(typeof q === "string" ? q : undefined);
  if (
    !(query && (kind === "documents" || kind === "posts")) ||
    !ALL_LOCALES.includes(locale as Locale) ||
    (category !== undefined &&
      !(typeof category === "string" && category.length <= MAX_CATEGORY_LENGTH))
  ) {
    throw new GuardError(400, "Invalid search");
  }
  return {
    category: category as string | undefined,
    kind,
    limit: wholeNumber(limit, BLOG_CONFIG.postsPerPage, MAX_LIMIT),
    locale: locale as Locale,
    offset: wholeNumber(offset, 0, MAX_OFFSET),
    query,
  };
};

// The site on another deployment asks here for what Payload's REST cannot express.
export const GET = route({
  config,
  gate: siteReader,
  handler: async ({ caller, input: { kind, ...ranking } }) => {
    if (kind === "posts") {
      return await rankPostsInDatabase(ranking);
    }

    const ranked = await rankDocumentsInDatabase(ranking.query, ranking.locale);
    const readable = await Promise.all(
      (Object.keys(SLUG_OF) as SearchCollection[]).map(async (collection) => {
        const ids = ranked
          .filter((item) => item.collection === collection)
          .map((item) => item.documentId);
        if (ids.length === 0) {
          return [];
        }
        const { docs } = await caller.find({
          collection: SLUG_OF[collection],
          depth: 0,
          limit: ids.length,
          pagination: false,
          select: {},
          where: { id: { in: ids } },
        });
        return docs.map((doc) => `${collection}:${doc.id}`);
      })
    );
    const allowed = new Set(readable.flat());
    return ranked.filter((item) => allowed.has(`${item.collection}:${item.documentId}`));
  },
  input: parse,
  kind: "gated",
  method: "GET",
});
