import { describe, expect, it, vi } from "vitest";
import type { ResolvedPagesConfig } from "../../../src/config/resolvePagesConfig";
import { MAX_LABELS, resolvePageLabels } from "../../../src/services/pageFilter/resolvePageLabels";
import { fakeLookup } from "../../__helpers__/lookup";

function cfg(over: Partial<ResolvedPagesConfig> = {}): ResolvedPagesConfig {
  return {
    collections: [{ slug: "pages", publishedOnly: true, titleField: "title" }],
    syntheticRefs: ["__home"],
    dimensions: {
      pageRef: "customEvent:fr_page_ref",
      contentLocale: "customEvent:fr_content_locale",
    },
    resolvePagePath: (ref) => (ref === "__home" ? "/" : `/p/${ref.split(":")[1]}`),
    ...over,
  };
}

const lookupWith = (docs: Array<Record<string, unknown> & { id: number }>) =>
  fakeLookup({ pages: { docs } }, { locales: ["en", "de"] });

describe("resolvePageLabels", () => {
  it("resolves title from the CMS doc (default locale) and path from the callback", async () => {
    const map = await resolvePageLabels(lookupWith([{ id: 42, title: "Why Pick Us" }]), cfg(), [
      "pages:42",
    ]);
    expect(map.get("pages:42")).toEqual({ path: "/p/42", title: "Why Pick Us" });
  });

  it("queries the title field at the default locale, selecting only that field", async () => {
    const lookup = lookupWith([{ id: 1, title: "A" }]);
    await resolvePageLabels(lookup, cfg(), ["pages:1"]);
    const [call] = lookup.caller.find.mock.calls[0];
    expect(call).toMatchObject({
      collection: "pages",
      locale: "en",
      where: { id: { in: [1] } },
      select: { title: true },
    });
  });

  it("resolves synthetic refs via the callback; title falls back to the path", async () => {
    const map = await resolvePageLabels(lookupWith([]), cfg(), ["__home"]);
    expect(map.get("__home")).toEqual({ path: "/", title: "/" });
  });

  it("keeps the bare ref, without asking for a path, for a page the caller cannot read", async () => {
    const resolvePagePath = vi.fn(() => "/secret-path");
    const map = await resolvePageLabels(lookupWith([]), cfg({ resolvePagePath }), ["pages:99"]);
    expect(map.get("pages:99")).toEqual({ path: "pages:99", title: "pages:99" });
    expect(resolvePagePath).not.toHaveBeenCalled();
  });

  it("looks up only refs of configured collections", async () => {
    const lookup = fakeLookup({ users: { docs: [{ id: 1, title: "admin@x" }] } });
    const map = await resolvePageLabels(lookup, cfg(), ["users:1"]);
    expect(lookup.caller.find).not.toHaveBeenCalled();
    expect(map.get("users:1")).toEqual({ path: "users:1", title: "users:1" });
  });

  it("looks up at most MAX_LABELS refs", async () => {
    const lookup = lookupWith([]);
    const refs = Array.from({ length: MAX_LABELS + 50 }, (_, i) => `pages:${i}`);
    const map = await resolvePageLabels(lookup, cfg(), refs);
    expect(map.size).toBe(MAX_LABELS);
    const [call] = lookup.caller.find.mock.calls[0];
    expect((call as { where: { id: { in: unknown[] } } }).where.id.in).toHaveLength(MAX_LABELS);
  });

  it("honors a custom titleField", async () => {
    const lookup = fakeLookup({ posts: { docs: [{ id: 7, name: "Headless CMS" }] } });
    const map = await resolvePageLabels(
      lookup,
      cfg({ collections: [{ slug: "posts", publishedOnly: true, titleField: "name" }] }),
      ["posts:7"]
    );
    expect(map.get("posts:7")?.title).toBe("Headless CMS");
  });

  it("degrades gracefully when one collection's find throws, without poisoning others", async () => {
    const lookup = fakeLookup({ broken: {}, pages: {} });
    lookup.caller.find
      .mockRejectedValueOnce(new Error("DB down"))
      .mockResolvedValueOnce({ docs: [{ id: 5, title: "Healthy Page" }] });
    const config = cfg({
      collections: [
        { slug: "broken", publishedOnly: true, titleField: "title" },
        { slug: "pages", publishedOnly: true, titleField: "title" },
      ],
    });
    const map = await resolvePageLabels(lookup, config, ["broken:1", "pages:5"]);
    expect(map.get("broken:1")).toEqual({ path: "broken:1", title: "broken:1" });
    expect(map.get("pages:5")).toEqual({ path: "/p/5", title: "Healthy Page" });
  });
});
