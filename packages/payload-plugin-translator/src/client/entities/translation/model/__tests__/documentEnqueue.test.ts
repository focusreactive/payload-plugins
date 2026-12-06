import { describe, expect, it } from "vitest";

import { documentEnqueue } from "../documentEnqueue.js";

const document = { collection: "pages", id: "42" };

describe("a document's enqueue body", () => {
  it("translates the locales whole with no filter", () => {
    expect(documentEnqueue({ document, targets: ["de", "fr"], scope: { kind: "whole" } })).toEqual({
      target_lng: ["de", "fr"],
      collection_slug: "pages",
      collection_id: ["42"],
    });
  });

  it("names the picked leaves", () => {
    expect(
      documentEnqueue({
        document,
        targets: ["fr"],
        scope: { kind: "leaves", addresses: ["title", "meta.description"], answers: {} },
      })
    ).toEqual({
      target_lng: ["fr"],
      collection_slug: "pages",
      collection_id: ["42"],
      filters: [{ kind: "leaves", addresses: ["title", "meta.description"] }],
    });
  });

  it("asks for what is behind by the stale rule", () => {
    expect(
      documentEnqueue({ document, targets: ["fr"], scope: { kind: "behind" } }).filters
    ).toEqual([{ kind: "rule", name: "stale" }]);
  });

  it("never asks to publish", () => {
    const body = documentEnqueue({
      document,
      targets: ["fr"],
      scope: { kind: "whole" },
    });
    expect(body).not.toHaveProperty("publish_on_translation");
  });
});

describe("a document's enqueue body — per-locale lists", () => {
  it("asks for a rebuild of the whole document, with no filter, when translating anew", () => {
    expect(documentEnqueue({ document, targets: ["de"], scope: { kind: "anew" } })).toEqual({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["42"],
      rebuild: true,
    });
  });

  it("carries each picked list's own answer", () => {
    expect(
      documentEnqueue({
        document,
        targets: ["de"],
        scope: {
          kind: "leaves",
          addresses: ["sections.a1:hero.heading"],
          answers: { sections: "replace" },
        },
      })
    ).toEqual({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["42"],
      filters: [{ kind: "leaves", addresses: ["sections.a1:hero.heading"] }],
      unlinked_list_answers: { sections: "replace" },
    });
  });

  it("sends no answers member when there is none", () => {
    expect(
      documentEnqueue({
        document,
        targets: ["de"],
        scope: { kind: "leaves", addresses: ["title"], answers: {} },
      })
    ).toEqual({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["42"],
      filters: [{ kind: "leaves", addresses: ["title"] }],
    });
  });
});
