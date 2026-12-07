import { describe, it, expect } from "vitest";

import type { TranslationFilter } from "../../../../core/domain/selection/index.js";
import { scopesByLocale } from "../scopesByLocale.js";
import type { LocaleScope } from "../ScopesByLocale.types.js";

const stale: TranslationFilter[] = [{ kind: "rule", name: "stale" }];
const title: TranslationFilter[] = [{ kind: "leaves", addresses: ["title"] }];

const shared: LocaleScope = {
  filters: stale,
  lists: { rebuild: false, unlinkedLists: "append", answers: { sections: "replace" } },
};

describe("scopesByLocale", () => {
  it("gives every target the shared scope when no locale has its own", () => {
    const scopes = scopesByLocale({ targets: ["de", "fr"], shared, perLocale: undefined });

    expect([...scopes]).toEqual([
      ["de", shared],
      ["fr", shared],
    ]);
  });

  it("gives each target its own filters and list answers, under the shared list options", () => {
    const scopes = scopesByLocale({
      targets: ["de", "fr"],
      shared,
      perLocale: {
        de: { filters: title, unlinked_list_answers: { faq: "append" } },
        fr: { filters: stale },
      },
    });

    expect(scopes.get("de")).toEqual({
      filters: title,
      lists: { rebuild: false, unlinkedLists: "append", answers: { faq: "append" } },
    });
    expect(scopes.get("fr")).toEqual({
      filters: stale,
      lists: { rebuild: false, unlinkedLists: "append", answers: {} },
    });
  });

  it("translates a target with an empty entry or none at all whole, not under the shared filters", () => {
    const scopes = scopesByLocale({
      targets: ["de", "fr"],
      shared,
      perLocale: { de: {} },
    });

    const whole = { filters: [], lists: { rebuild: false, unlinkedLists: "append", answers: {} } };
    expect(scopes.get("de")).toEqual(whole);
    expect(scopes.get("fr")).toEqual(whole);
  });

  it("drops an entry whose locale is not among the targets", () => {
    const scopes = scopesByLocale({
      targets: ["de"],
      shared,
      perLocale: { de: { filters: stale }, xx: { filters: title } },
    });

    expect([...scopes.keys()]).toEqual(["de"]);
  });
});
