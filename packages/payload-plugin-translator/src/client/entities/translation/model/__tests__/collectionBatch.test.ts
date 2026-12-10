import { describe, expect, it } from "vitest";

import type { ListTranslationState } from "../../../../../types/wire/ListTranslationState.js";
import { batchOf, collectionEnqueue, liveDocumentsOf, liveKindsOf } from "../collectionBatch.js";

const AT = "2026-11-01T09:00:00.000Z";
const run = { locales: ["de"], queuedAt: AT };
const empty = { kind: "empty" } as const;

const LIST: ListTranslationState = {
  collection: "pages",
  docs: [
    { id: "1", locales: [{ locale: "de", content: empty, run: null }] },
    { id: "2", locales: [{ locale: "de", content: empty, run: { status: "queued", ...run } }] },
    { id: "3", locales: [{ locale: "de", content: empty, run: { status: "running", ...run } }] },
    {
      id: "4",
      locales: [{ locale: "de", content: empty, run: { status: "failed", message: "x", ...run } }],
    },
  ],
};

describe("the documents with a live run", () => {
  it("are those with a queued or running run on any locale", () => {
    expect([...liveDocumentsOf(LIST)].sort()).toEqual(["2", "3"]);
  });

  it("are not asked of a list state that was not read", () => {
    const unread = () => {
      // @ts-expect-error an unread list says nothing about which runs are live
      return liveDocumentsOf(undefined);
    };
    expect(unread).toBeTypeOf("function");
  });
});

describe("what a live document is doing", () => {
  it("is translating when any locale runs and queued when every live run only waits", () => {
    expect([...liveKindsOf(LIST)]).toEqual([
      ["2", "queued"],
      ["3", "translating"],
    ]);
  });

  it("is translating when one locale runs and another waits", () => {
    const mixed: ListTranslationState = {
      collection: "pages",
      docs: [
        {
          id: "5",
          locales: [
            { locale: "de", content: empty, run: { status: "queued", ...run } },
            { locale: "fr", content: empty, run: { status: "running", ...run } },
          ],
        },
      ],
    };
    expect(liveKindsOf(mixed).get("5")).toBe("translating");
  });

  it("is not asked of a list state that was not read", () => {
    const unread = () => {
      // @ts-expect-error an unread list says nothing about which runs are live
      return liveKindsOf(undefined);
    };
    expect(unread).toBeTypeOf("function");
  });
});

describe("editing the selection", () => {
  const live = new Set(["2"]);

  it("queues the selected documents in order and skips those with a live run", () => {
    expect(batchOf(["1", "2", "4"], new Set(), live)).toEqual({
      queue: ["1", "4"],
      skipped: ["2"],
    });
  });

  it("leaves out a removed document entirely", () => {
    expect(batchOf(["1", "2", "4"], new Set(["1", "2"]), live)).toEqual({
      queue: ["4"],
      skipped: [],
    });
  });

  it("queues nothing when every document is removed", () => {
    expect(batchOf(["1"], new Set(["1"]), live)).toEqual({ queue: [], skipped: [] });
  });
});

describe("the collection's enqueue body", () => {
  const base = {
    collection: "pages",
    targets: ["de", "fr"],
    documents: ["1", "4"],
    rebuild: false,
    unlinkedListsAnswer: "skip",
  } as const;

  it("translates the documents whole into the chosen locales, without publishing", () => {
    expect(collectionEnqueue({ ...base, onlyBehind: false })).toEqual({
      target_lng: ["de", "fr"],
      collection_slug: "pages",
      collection_id: ["1", "4"],
    });
  });

  it("asks for a rebuild, with no filter, when translating anew", () => {
    expect(collectionEnqueue({ ...base, onlyBehind: true, rebuild: true })).toEqual({
      target_lng: ["de", "fr"],
      collection_slug: "pages",
      collection_id: ["1", "4"],
      rebuild: true,
    });
  });

  it("carries the editor's answer for lists whose blocks don't match, as append or replace", () => {
    const body = { target_lng: ["de", "fr"], collection_slug: "pages", collection_id: ["1", "4"] };

    expect(
      collectionEnqueue({ ...base, onlyBehind: false, unlinkedListsAnswer: "append" })
    ).toEqual({ ...body, unlinked_lists: "append" });
    expect(
      collectionEnqueue({ ...base, onlyBehind: false, unlinkedListsAnswer: "replace" })
    ).toEqual({ ...body, unlinked_lists: "replace" });
  });

  it("sends no answer when it is the server's default, or when translating anew", () => {
    const body = { target_lng: ["de", "fr"], collection_slug: "pages", collection_id: ["1", "4"] };

    expect(collectionEnqueue({ ...base, onlyBehind: false, unlinkedListsAnswer: "skip" })).toEqual(
      body
    );
    expect(
      collectionEnqueue({
        ...base,
        onlyBehind: false,
        rebuild: true,
        unlinkedListsAnswer: "append",
      })
    ).toEqual({ ...body, rebuild: true });
  });

  it("asks for only what is behind with the stale rule", () => {
    expect(collectionEnqueue({ ...base, onlyBehind: true })).toEqual({
      target_lng: ["de", "fr"],
      collection_slug: "pages",
      collection_id: ["1", "4"],
      filters: [{ kind: "rule", name: "stale" }],
    });
  });

  it("cannot be built without a document or a locale", () => {
    const withoutDocuments = () => {
      // @ts-expect-error an enqueue names at least one document
      return collectionEnqueue({ ...base, documents: [], onlyBehind: false });
    };
    const withoutLocales = () => {
      // @ts-expect-error an enqueue names at least one locale
      return collectionEnqueue({ ...base, targets: [], onlyBehind: false });
    };
    expect([withoutDocuments, withoutLocales]).toHaveLength(2);
  });
});
