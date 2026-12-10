import { describe, expect, it } from "vitest";

import { AUTO_TRANSLATE_CUSTOM_KEY } from "../../../../core/domain/auto-translate/index.js";
import { collectionFacts } from "../collectionFacts.js";

const header = { kind: "global", config: { slug: "site-header" } } as const;
const footer = {
  kind: "global",
  config: {
    slug: "footer",
    label: { en: "Page footer", de: "Fusszeile" },
    versions: { drafts: true },
  },
} as const;
const nav = {
  kind: "global",
  config: { slug: "nav", label: "Navigation", versions: { drafts: false } },
} as const;
const pages = { kind: "collection", config: { slug: "pages" } } as const;

describe("the facts the admin is given about what is managed", () => {
  it("keeps a collection and a global of one slug apart, in two maps", () => {
    const facts = collectionFacts([pages, { kind: "global", config: { slug: "pages" } }], "en");

    expect(Object.keys(facts.collections)).toEqual(["pages"]);
    expect(Object.keys(facts.globals)).toEqual(["pages"]);
  });

  it("gives a collection nothing but its auto-translate facts", () => {
    expect(collectionFacts([pages], "en").collections.pages).toEqual({ autoTranslate: null });
  });

  it("gives no auto-translate facts to a project without localization", () => {
    const opted = {
      kind: "collection",
      config: { slug: "posts", custom: { [AUTO_TRANSLATE_CUSTOM_KEY]: { targets: ["de"] } } },
    } as const;

    expect(collectionFacts([opted], "en").collections.posts?.autoTranslate).toEqual({
      source: "en",
      targets: ["de"],
    });
    expect(collectionFacts([opted], undefined).collections.posts?.autoTranslate).toBeNull();
  });

  it("names a global by its own label, a string or the first of a per-language record, else by its slug", () => {
    const { globals } = collectionFacts([header, footer, nav], "en");

    expect(globals["site-header"]?.label).toBe("Site Header");
    expect(globals.footer?.label).toBe("Page footer");
    expect(globals.nav?.label).toBe("Navigation");
  });

  it("reads whether a global keeps drafts off its own versions config", () => {
    const { globals } = collectionFacts([header, footer, nav], "en");

    expect(globals["site-header"]?.drafts).toBe(false);
    expect(globals.footer?.drafts).toBe(true);
    expect(globals.nav?.drafts).toBe(false);
  });

  it("carries no storage key and no fixed id for a global, and no field a collection lacks except label and drafts", () => {
    const facts = collectionFacts([pages, header, footer], "en");

    expect(JSON.stringify(facts)).not.toContain("global:");
    expect(JSON.stringify(facts)).not.toContain('"id"');
    expect(Object.keys(facts.globals.footer ?? {}).sort()).toEqual(
      [...Object.keys(facts.collections.pages ?? {}), "label", "drafts"].sort()
    );
  });
});
