import { getPayload, type Payload } from "payload";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { getBlogPageSettings } from "@/dal/getBlogPageSettings";
import { getSiteSettings } from "@/dal/getSiteSettings";
import type { Locale } from "@/lib/types";
import config from "@/payload.config";
import type { SiteSetting } from "@/payload-types";

vi.mock("next/cache", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/cache")>()),
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: <T>(load: T) => load,
}));

vi.mock("next-intl/navigation", () => ({ createNavigation: () => ({}) }));

vi.mock("next/headers", () => ({
  cookies: async () => ({ delete: vi.fn(), get: () => undefined }),
  draftMode: async () => ({ disable: vi.fn(), enable: vi.fn(), isEnabled: false }),
  headers: async () => new Headers(),
}));

const DEFAULT_BLOG = {
  en: {
    description: "Blog page description",
    meta: { robots: "index" },
    readMoreLabel: "Read More",
    relatedPostsLabel: "Related Articles",
    title: "Blog",
  },
  es: {
    description: "Descripción de la página de blog",
    meta: { robots: "index" },
    readMoreLabel: "Leer más",
    relatedPostsLabel: "Artículos relacionados",
    title: "Blog",
  },
} satisfies Record<Locale, SiteSetting["blog"]>;

let payload: Payload;

const databaseReturns = (settings: Partial<SiteSetting>) =>
  vi.spyOn(payload.db, "findGlobal").mockResolvedValue(settings as never);

describe("the blog settings a visitor reads", () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config });
  });

  it.each(["en", "es"] as const)(
    "are the defaults in %s while Site Settings are not published",
    async (locale) => {
      databaseReturns({});

      expect(await getBlogPageSettings({ locale })).toEqual(DEFAULT_BLOG[locale]);
      expect((await getSiteSettings({ locale })).blog).toEqual(DEFAULT_BLOG[locale]);
    }
  );

  it("open the blog page while Site Settings are not published", async () => {
    databaseReturns({});
    const { default: BlogPage, generateMetadata } =
      await import("@/app/(frontend)/[locale]/blog/page");
    const request = {
      params: Promise.resolve({ locale: "en" as const }),
      searchParams: Promise.resolve({}),
    };

    expect(await BlogPage(request)).toBeTruthy();
    expect(await generateMetadata(request)).toMatchObject({
      robots: { index: true },
      title: "Blog | Site",
    });
  });

  it("are the published ones once Site Settings are published", async () => {
    const blog = { ...DEFAULT_BLOG.en, readMoreLabel: "Open", title: "Field notes" };
    databaseReturns({ _status: "published", blog, id: 1 });

    expect(await getBlogPageSettings({ locale: "en" })).toMatchObject(blog);
    expect((await getSiteSettings({ locale: "en" })).blog).toMatchObject(blog);
  });
});
