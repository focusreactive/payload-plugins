import { beforeEach, describe, expect, it } from "vitest";
import type { ResolvedPagesConfig } from "../../../src/config/resolvePagesConfig";
import {
  __clearActiveExistingRefs,
  getActiveExistingRefs,
} from "../../../src/services/pageFilter/activeRefsHolder";
import {
  __clearPageFilterCaches,
  buildPageFilterContext,
} from "../../../src/services/pageFilter/buildPageFilterContext";
import { fakeLookup } from "../../__helpers__/lookup";

const cfg: ResolvedPagesConfig = {
  collections: [{ slug: "pages", publishedOnly: true, titleField: "title" }],
  syntheticRefs: ["__home"],
  dimensions: {
    pageRef: "customEvent:fr_page_ref",
    contentLocale: "customEvent:fr_content_locale",
  },
  resolvePagePath: (ref) => (ref === "__home" ? "/" : `/p/${ref.split(":")[1]}`),
};

describe("buildPageFilterContext", () => {
  beforeEach(() => {
    __clearPageFilterCaches();
    __clearActiveExistingRefs();
  });

  it("returns null when pages config is null (feature off)", async () => {
    const lookup = fakeLookup({});
    expect(await buildPageFilterContext(lookup, null)).toBeNull();
    expect(lookup.caller.find).not.toHaveBeenCalled();
  });

  it("returns refs + dim names and publishes the refs to the active holder", async () => {
    const ctx = await buildPageFilterContext(fakeLookup({ pages: { docs: [{ id: 1 }] } }), cfg);
    expect(ctx?.refs.sort()).toEqual(["__home", "pages:1"]);
    expect(ctx?.pageRefDim).toBe("customEvent:fr_page_ref");
    expect(ctx?.contentLocaleDim).toBe("customEvent:fr_content_locale");
    expect(getActiveExistingRefs().sort()).toEqual(["__home", "pages:1"]);
  });

  it("matches no page, rather than every page, for a caller who reads none", async () => {
    const ctx = await buildPageFilterContext(fakeLookup({ pages: {} }), {
      ...cfg,
      syntheticRefs: [],
    });
    expect(ctx?.refs).toHaveLength(1);
    expect(ctx?.refs[0]).not.toMatch(/^pages:/u);
  });

  it("exposes resolveLabels that maps refs to {path,title}", async () => {
    const ctx = await buildPageFilterContext(
      fakeLookup({ pages: { docs: [{ id: 5, title: "Five" }] } }),
      cfg
    );
    const labels = await ctx!.resolveLabels(["pages:5", "__home"]);
    expect(labels.get("pages:5")).toEqual({ path: "/p/5", title: "Five" });
    expect(labels.get("__home")).toEqual({ path: "/", title: "/" });
  });

  it("keeps refs and labels apart per user", async () => {
    const pages = { docs: [{ id: 5, title: "Five" }] };
    const first = fakeLookup({ pages }, { user: { id: 1, collection: "users" } });
    await (await buildPageFilterContext(first, cfg))!.resolveLabels(["pages:5"]);

    const second = fakeLookup({ pages: {} }, { user: { id: 2, collection: "users" } });
    const ctx = await buildPageFilterContext(second, cfg);
    const labels = await ctx!.resolveLabels(["pages:5"]);
    expect(ctx?.refs).toEqual(["__home"]);
    expect(labels.get("pages:5")?.title).toBe("pages:5");
    expect(second.caller.find).toHaveBeenCalledTimes(2);
  });
});
