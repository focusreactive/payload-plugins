import { describe, expect, it } from "vitest";

import { EnqueueDocumentInputSchema } from "../../../../../server/features/enqueue-translation/model.js";
import { documentEnqueue, documentRunEnqueue } from "../documentEnqueue.js";

const document = { kind: "collection", collection: "pages", id: "42" } as const;

describe("a document's enqueue body", () => {
  it("translates the locales whole with no filter", () => {
    expect(
      documentEnqueue({ document, targets: ["de", "fr"], scope: { kind: "whole", answers: {} } })
    ).toEqual({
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
      documentEnqueue({ document, targets: ["fr"], scope: { kind: "behind", answers: {} } }).filters
    ).toEqual([{ kind: "rule", name: "stale" }]);
  });

  it("never asks to publish", () => {
    const body = documentEnqueue({
      document,
      targets: ["fr"],
      scope: { kind: "whole", answers: {} },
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

describe("a document's run with a scope per locale", () => {
  it("sends one entry per locale and no shared scope", () => {
    expect(
      documentRunEnqueue({
        document,
        scopes: [
          ["fr", { kind: "behind", answers: {} }],
          ["es", { kind: "whole", answers: {} }],
          [
            "nl",
            { kind: "leaves", addresses: ["sidebar.s1.text"], answers: { sidebar: "append" } },
          ],
        ],
      })
    ).toEqual({
      target_lng: ["fr", "es", "nl"],
      collection_slug: "pages",
      collection_id: ["42"],
      locale_scopes: {
        fr: { filters: [{ kind: "rule", name: "stale" }] },
        es: {},
        nl: {
          filters: [{ kind: "leaves", addresses: ["sidebar.s1.text"] }],
          unlinked_list_answers: { sidebar: "append" },
        },
      },
    });
  });
});

describe("a document's run — the list answers every form carries", () => {
  const body = documentRunEnqueue({
    document,
    scopes: [
      ["fr", { kind: "behind", answers: { sidebar: "replace" } }],
      ["es", { kind: "whole", answers: { sidebar: "append" } }],
      ["nl", { kind: "leaves", addresses: ["sidebar.s1.text"], answers: { sidebar: "append" } }],
      ["de", { kind: "whole", answers: {} }],
    ],
  });

  it("sends the answers beside the stale rule and with no filter at all", () => {
    expect(body.locale_scopes).toEqual({
      fr: {
        filters: [{ kind: "rule", name: "stale" }],
        unlinked_list_answers: { sidebar: "replace" },
      },
      es: { unlinked_list_answers: { sidebar: "append" } },
      nl: {
        filters: [{ kind: "leaves", addresses: ["sidebar.s1.text"] }],
        unlinked_list_answers: { sidebar: "append" },
      },
      de: {},
    });
  });

  it("is a body the enqueue route accepts", () => {
    expect(EnqueueDocumentInputSchema.safeParse(body).success).toBe(true);
  });
});
