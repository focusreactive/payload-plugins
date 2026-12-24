import { describe, expect, it } from "vitest";
import type { ResolvedPagesConfig } from "../../../src/config/resolvePagesConfig";
import {
  getExistingPageRefs,
  MAX_PAGES_PER_COLLECTION,
} from "../../../src/services/pageFilter/getExistingPageRefs";
import { fakeLookup } from "../../__helpers__/lookup";

const cfg = (collections: ResolvedPagesConfig["collections"], syntheticRefs = ["__home"]) => ({
  collections,
  syntheticRefs,
  dimensions: {
    pageRef: "customEvent:fr_page_ref",
    contentLocale: "customEvent:fr_content_locale",
  },
});

describe("getExistingPageRefs", () => {
  it("builds collection:id refs from what the caller reads, plus synthetic refs", async () => {
    const lookup = fakeLookup({
      page: { docs: [{ id: 42 }, { id: 7 }] },
      posts: { docs: [{ id: 7 }] },
    });
    const refs = await getExistingPageRefs(
      lookup,
      cfg([
        { slug: "page", publishedOnly: true, titleField: "title" },
        { slug: "posts", publishedOnly: true, titleField: "title" },
      ])
    );
    expect([...refs].sort()).toEqual(["__home", "page:42", "page:7", "posts:7"]);
  });

  it("asks only for published ids, capped, when the collection has drafts", async () => {
    const lookup = fakeLookup({ page: { docs: [{ id: 1 }], drafts: true } });
    await getExistingPageRefs(
      lookup,
      cfg([{ slug: "page", publishedOnly: true, titleField: "title" }])
    );
    expect(lookup.caller.find).toHaveBeenCalledWith({
      collection: "page",
      depth: 0,
      limit: MAX_PAGES_PER_COLLECTION,
      select: { id: true },
      where: { _status: { equals: "published" } },
    });
  });

  it("does not filter by _status without drafts or when publishedOnly is false", async () => {
    const lookup = fakeLookup({ events: { docs: [{ id: 3 }] }, news: { docs: [], drafts: true } });
    await getExistingPageRefs(
      lookup,
      cfg([
        { slug: "events", publishedOnly: true, titleField: "title" },
        { slug: "news", publishedOnly: false, titleField: "title" },
      ])
    );
    for (const [args] of lookup.caller.find.mock.calls) {
      expect(args).not.toHaveProperty("where");
    }
  });

  it("skips a configured collection the config does not have", async () => {
    const lookup = fakeLookup({});
    const refs = await getExistingPageRefs(
      lookup,
      cfg([{ slug: "gone", publishedOnly: true, titleField: "title" }], [])
    );
    expect([...refs]).toEqual([]);
    expect(lookup.caller.find).not.toHaveBeenCalled();
  });
});
