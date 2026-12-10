import config from "@payload-config";
import { route } from "@focus-reactive/payload-plugin-guard";

import { formatGlobalCacheTag, getAllDocuments, getCachedGlobal } from "@/dal";
import { BLOG_CONFIG } from "@/lib/config/blog";
import { I18N_CONFIG } from "@/lib/config/i18n";
import type { Locale } from "@/lib/types";
import { cacheTag } from "@/lib/utils/cacheTags";
import { buildUrl } from "@/lib/utils/path/buildUrl";
import { scopedCache } from "@/lib/utils/scopedCache";

interface Entry {
  url: string;
  title: string;
  description?: string | null;
}

const isIndexable = (robots?: string | null) => robots === "index" || robots === undefined;

const inline = (text: string) => text.replace(/\s+/gu, " ").trim();

const formatEntry = ({ url, title, description }: Entry) =>
  `- [${inline(title).replace(/[[\]\\]/gu, "\\$&")}](${url})${description ? `: ${inline(description)}` : ""}`;

const formatSection = (heading: string, entries: Entry[]) =>
  entries.length ? [`## ${heading}`, "", ...entries.map(formatEntry), ""] : [];

async function generateLlmsTxt(): Promise<string> {
  const { defaultLocale, locales } = I18N_CONFIG;
  const locale = defaultLocale as Locale;

  const [settings, pages, posts] = await Promise.all([
    getCachedGlobal("site-settings", 2, locale, { draft: false, user: null })(),
    getAllDocuments("page", {
      locale,
      select: { breadcrumbs: true, meta: true, title: true, _abVariantOf: true },
      sort: "title",
      where: { _status: { equals: "published" } },
    }),
    getAllDocuments(BLOG_CONFIG.collection, {
      locale,
      select: { meta: true, slug: true, title: true },
      sort: "-publishedAt",
      where: { _status: { equals: "published" } },
    }),
  ]);

  const homeUrl = buildUrl({ collection: "page", locale });
  const pageEntries = pages
    .filter((page) => !page._abVariantOf && isIndexable(page.meta?.robots))
    .map((page) => ({
      description: page.meta?.description,
      title: page.meta?.title || page.title,
      url: buildUrl({ breadcrumbs: page.breadcrumbs, collection: "page", locale }),
    }));
  const postEntries = posts
    .filter((post) => isIndexable(post.meta?.robots))
    .map((post) => ({
      description: post.meta?.description,
      title: post.meta?.title || post.title,
      url: buildUrl({ collection: "posts", locale, slug: post.slug }),
    }));
  const otherLocales = locales
    .filter(({ code }) => code !== defaultLocale)
    .map(({ code, label }) => ({
      title: `Home (${label})`,
      url: buildUrl({ collection: "page", locale: code }),
    }));

  const description = settings.seo?.defaultDescription;
  const lines = [
    `# ${settings.general?.siteName || new URL(homeUrl).hostname}`,
    "",
    ...(description ? [`> ${inline(description)}`, ""] : []),
    ...formatSection("Pages", pageEntries),
    ...formatSection("Blog", [
      { title: "Blog", url: buildUrl({ collection: "posts", locale }) },
      ...postEntries,
    ]),
    ...formatSection("Other languages", otherLocales),
  ];

  return `${lines.join("\n").trimEnd()}\n`;
}

const getCachedLlmsTxt = scopedCache(generateLlmsTxt, ["llms-txt"], {
  revalidate: false,
  tags: [
    cacheTag({ type: "sitemap" }),
    formatGlobalCacheTag("site-settings", I18N_CONFIG.defaultLocale as Locale),
  ],
});

export const GET = route({
  config,
  method: "GET",
  kind: "public",
  handler: async () =>
    new Response(await getCachedLlmsTxt(), {
      headers: { "Content-Type": "text/markdown; charset=utf-8" },
    }),
});
