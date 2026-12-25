import { text } from "node:stream/consumers";

import { screen } from "@testing-library/react";
import { createTranslator } from "next-intl";
import { prerenderToNodeStream } from "react-dom/static";
import { beforeEach, describe, expect, it, vi } from "vitest";

import HomePage, { generateMetadata } from "@/app/(frontend)/[locale]/page";
import type { Locale } from "@/lib/types";
import en from "@/messages/en.json";
import es from "@/messages/es.json";

const PUBLISHED = "The published home page";

const site = vi.hoisted(() => ({
  homePage: null as object | null,
  redirects: [] as object[],
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async ({
    locale,
    namespace,
  }: {
    locale: Locale;
    namespace: "homePlaceholder";
  }) => createTranslator({ locale, messages: { en, es }[locale], namespace }),
}));

vi.mock("@/dal/getPageBySlug", () => ({ getPageBySlug: async () => site.homePage }));

vi.mock("@/dal/getRedirects", () => ({ getCachedRedirects: () => async () => site.redirects }));

vi.mock("@/dal/getDocument", () => ({ getCachedDocumentByID: vi.fn() }));

vi.mock("@/lib/utils/generateMeta", () => ({ generateMeta: async () => ({ title: PUBLISHED }) }));

vi.mock("@/app/(frontend)/[locale]/[...slug]/page", () => ({
  default: () => <h1>{PUBLISHED}</h1>,
}));

const propsIn = (locale: Locale) => ({ params: Promise.resolve({ locale }) });

const open = async (locale: Locale = "en") => {
  const { prelude } = await prerenderToNodeStream(<HomePage {...propsIn(locale)} />);
  document.body.innerHTML = await text(prelude);
};

beforeEach(() => {
  site.homePage = null;
  site.redirects = [];
});

describe("the root of a site without a home page", () => {
  it.each([
    ["en", "This site has no home page yet", "Open the admin panel"],
    ["es", "Este sitio aún no tiene página de inicio", "Abrir el panel de administración"],
  ] as const)("says in %s how to make one and leads to the admin", async (locale, title, link) => {
    await open(locale);

    expect(screen.getByRole("heading", { level: 1, name: title })).toBeTruthy();
    expect(screen.getByText(/“home”/u)).toBeTruthy();
    expect(screen.getByRole("link", { name: link }).getAttribute("href")).toBe("/admin");
  });

  it("stays out of search results under its own title", async () => {
    expect(await generateMetadata(propsIn("en"))).toEqual({
      robots: { follow: true, index: false },
      title: "This site has no home page yet",
    });
  });

  it("still follows a redirect from the root", async () => {
    site.redirects = [
      { from: "/", isActive: true, to: { type: "custom", url: "/welcome" }, type: "307" },
    ];

    await expect(open()).rejects.toMatchObject({
      digest: expect.stringContaining("NEXT_REDIRECT;replace;/welcome;307"),
    });
  });
});

describe("the root of a site with a published home page", () => {
  it("shows that page and its metadata", async () => {
    site.homePage = { slug: "home" };

    await open();

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(PUBLISHED);
    expect(screen.queryByRole("link", { name: "Open the admin panel" })).toBeNull();
    expect(await generateMetadata(propsIn("en"))).toEqual({ title: PUBLISHED });
  });
});
