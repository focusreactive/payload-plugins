import { beforeEach, describe, expect, it, vi } from "vitest";

const getAllDocuments = vi.fn();

vi.mock("@payload-config", () => ({ default: {} }));
vi.mock("@focus-reactive/payload-plugin-guard", () => ({
  route: ({ handler }: { handler: () => Promise<Response> }) => handler,
}));
vi.mock("@/lib/utils/scopedCache", () => ({ scopedCache: <T>(callback: T) => callback }));
vi.mock("@/dal", () => ({
  formatGlobalCacheTag: () => "site-settings_en",
  getAllDocuments: (collection: string) => getAllDocuments(collection),
  getCachedGlobal: () => async () => ({
    general: { siteName: "Acme" },
    seo: { defaultDescription: "We build things." },
  }),
}));

const { GET } = await import("@/app/llms.txt/route");

describe("GET /llms.txt", () => {
  beforeEach(() => {
    getAllDocuments.mockImplementation(async (collection: string) =>
      collection === "page"
        ? [
            { title: "Home", breadcrumbs: [{ url: "/home" }], meta: { description: "Welcome." } },
            { title: "Pricing", breadcrumbs: [{ url: "/pricing" }], meta: {} },
            { title: "Plans [new]\n2026", breadcrumbs: [{ url: "/plans" }], meta: {} },
            { title: "Hidden", breadcrumbs: [{ url: "/hidden" }], meta: { robots: "noindex" } },
            { title: "Variant", breadcrumbs: [{ url: "/pricing-b" }], _abVariantOf: 2 },
          ]
        : [{ title: "First post", slug: "first-post", meta: { description: "The first." } }]
    );
  });

  it("lists indexable pages and posts as Markdown with an H1 and a summary", async () => {
    const response = await (GET as unknown as () => Promise<Response>)();
    const body = await response.text();

    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(body.startsWith("# Acme\n\n> We build things.\n")).toBe(true);
    expect(body).toContain("[Pricing](");
    expect(body).toContain("[Plans \\[new\\] 2026](");
    expect(body).toContain("[First post](");
    expect(body).toContain(": The first.");
    expect(body).toContain("/es)");
    expect(body).not.toContain("Hidden");
    expect(body).not.toContain("Variant");
  });
});
