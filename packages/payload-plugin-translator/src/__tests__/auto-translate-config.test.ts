import { describe, it, expect } from "vitest";
import type { CollectionConfig, GlobalConfig } from "payload";

import { getAutoTranslateConfig } from "../core/domain/auto-translate/index.js";
import { withAutoTranslate } from "../auto-translate-config.js";

const collection = (over: Partial<CollectionConfig> = {}): CollectionConfig =>
  ({ slug: "posts", fields: [], ...over }) as CollectionConfig;

describe("withAutoTranslate / getAutoTranslateConfig round-trip", () => {
  it("stamps config on custom and reads it back", () => {
    const configured = withAutoTranslate(collection(), { targets: ["de", "fr"], debounceMs: 2000 });
    expect(getAutoTranslateConfig(configured)).toEqual({ targets: ["de", "fr"], debounceMs: 2000 });
  });

  it("returns null when the collection is not opted in", () => {
    expect(getAutoTranslateConfig(collection())).toBeNull();
    expect(getAutoTranslateConfig({})).toBeNull();
  });

  it("does not mutate the input collection", () => {
    const input = collection();
    withAutoTranslate(input, { targets: ["de"] });
    expect(input.custom).toBeUndefined();
  });

  it("preserves existing custom keys", () => {
    const configured = withAutoTranslate(collection({ custom: { other: 1 } }), {
      targets: ["de"],
    });
    expect((configured.custom as Record<string, unknown>).other).toBe(1);
  });
});

describe("withAutoTranslate offers no way for a save with no user to queue a run", () => {
  it("accepts no option that opts an anonymous save back in", () => {
    // @ts-expect-error -- there is no such option
    withAutoTranslate(collection(), { targets: ["de"], allowAnonymous: true });
    // @ts-expect-error -- there is no such option
    withAutoTranslate(collection(), { targets: ["de"], trustNoUser: true });
    expect(true).toBe(true);
  });
});

describe("withAutoTranslate on a global", () => {
  const global: GlobalConfig = { slug: "header", fields: [] };

  it("stamps the rule on the global's custom and reads it back", () => {
    const configured = withAutoTranslate(global, { targets: ["de"] });
    expect(getAutoTranslateConfig(configured)).toEqual({ targets: ["de"] });
    expect(configured.slug).toBe("header");
  });

  it("does not mutate the input global and keeps its other custom keys", () => {
    const input: GlobalConfig = { ...global, custom: { other: 1 } };
    const configured = withAutoTranslate(input, { targets: ["de"] });
    expect(input.custom).toEqual({ other: 1 });
    expect((configured.custom as Record<string, unknown>).other).toBe(1);
  });
});
