import { describe, expect, it, vi } from "vitest";

import type { ViewDocuments } from "../../../../types/wire/ViewDocuments.js";
import { withErrorHandler } from "../../../shared/http/withErrorHandler.js";
import { GetViewDocumentsHandler } from "../handler.js";

import { AVAILABLE, requestFor, type CollectionWorld } from "./world.js";

const POSTS: CollectionWorld = {
  slug: "posts",
  useAsTitle: "title",
  docs: [
    { id: "1", title: { en: "Alpha", de: "Alpha de" } },
    { id: "2", title: { en: "Beta", de: "Beta de" } },
    { id: "3", title: { en: "Gamma" } },
  ],
};

const read = async (
  worlds: CollectionWorld[],
  body: unknown,
  over: Parameters<typeof requestFor>[2] = {},
  most = 500
) => {
  const handler = new GetViewDocumentsHandler({
    availableCollections: AVAILABLE(...worlds.map((world) => world.slug)),
    maxDocumentsPerRequest: most,
  });
  const { req, find } = requestFor(worlds, body, over);
  const response = await withErrorHandler(handler.handle.bind(handler))(req);
  const answer = response.status === 200 ? ((await response.json()).data as ViewDocuments) : null;
  return { response, answer, find, req };
};

describe("the documents a list view shows", () => {
  it("answers the total and each document's id with its title", async () => {
    const { answer } = await read([POSTS], { locale: "en" });

    expect(answer).toEqual({
      total: 3,
      docs: [
        { id: "1", title: "Alpha" },
        { id: "2", title: "Beta" },
        { id: "3", title: "Gamma" },
      ],
    });
  });

  it("includes a document whose draft matches the search while its published version would not", async () => {
    const drafted: CollectionWorld = {
      ...POSTS,
      docs: [
        { id: "1", title: { en: "Old name" }, draftTitle: { en: "Needle in the draft" } },
        { id: "2", title: { en: "Needle published" }, draftTitle: { en: "Renamed" } },
      ],
    };

    const { answer } = await read([drafted], { locale: "en", search: "Needle" });

    expect(answer?.docs?.map((doc) => doc.id)).toEqual(["1"]);
  });

  it("leaves out a document the host's base filter hides, and hands the filter the list's own page, limit and sort", async () => {
    const baseListFilter = vi.fn(() => ({ id: { not_equals: "2" } }));
    const filtered: CollectionWorld = { ...POSTS, baseListFilter };

    const { answer, req } = await read([filtered], {
      locale: "en",
      page: 2,
      limit: 25,
      sort: "-title",
    });

    expect(answer?.docs?.map((doc) => doc.id)).toEqual(["1", "3"]);
    expect(baseListFilter).toHaveBeenCalledWith(
      expect.objectContaining({ page: 2, limit: 25, sort: "-title", req })
    );
  });

  it("accepts a list that was opened with a limit above a thousand and hands it to the host's base filter", async () => {
    const baseListFilter = vi.fn(() => ({}));

    const { response, answer } = await read([{ ...POSTS, baseListFilter }], {
      locale: "en",
      limit: 2000,
    });

    expect(response.status).toBe(200);
    expect(answer?.total).toBe(3);
    expect(baseListFilter).toHaveBeenCalledWith(expect.objectContaining({ limit: 2000 }));
  });

  it("hands the host's base filter the first page when the list names none", async () => {
    const baseListFilter = vi.fn(() => ({}));

    await read([{ ...POSTS, baseListFilter }], { locale: "en" });

    expect(baseListFilter).toHaveBeenCalledWith(expect.objectContaining({ page: 1 }));
  });

  it("refuses page 0, which no Payload list has", async () => {
    const { response } = await read([POSTS], { locale: "en", page: 0 });

    expect(response.status).toBe(400);
  });

  it("leaves out a document the caller may not read", async () => {
    const restricted: CollectionWorld = {
      ...POSTS,
      docs: [
        { id: "1", title: { en: "Mine" }, readableBy: ["anna"] },
        { id: "2", title: { en: "Theirs" }, readableBy: ["bob"] },
      ],
    };

    const { answer } = await read([restricted], { locale: "en" });

    expect(answer).toEqual({ total: 1, docs: [{ id: "1", title: "Mine" }] });
  });

  it("reads as the caller even when nobody is named, never with the read unchecked", async () => {
    const restricted: CollectionWorld = {
      ...POSTS,
      docs: [{ id: "1", title: { en: "Mine" }, readableBy: ["anna"] }],
    };

    const { answer } = await read([restricted], { locale: "en" }, { user: null });

    expect(answer).toEqual({ total: 0, docs: [] });
  });

  it("gives null for a title that is empty in the asked locale, not another locale's title", async () => {
    const { answer } = await read([POSTS], { locale: "de" });

    expect(answer?.docs).toEqual([
      { id: "1", title: "Alpha de" },
      { id: "2", title: "Beta de" },
      { id: "3", title: null },
    ]);
  });

  it("gives null for an empty string title", async () => {
    const blank: CollectionWorld = { ...POSTS, docs: [{ id: "1", title: { en: "" } }] };

    const { answer } = await read([blank], { locale: "en" });

    expect(answer?.docs).toEqual([{ id: "1", title: null }]);
  });

  it("gives null for every title when the collection is titled by its id", async () => {
    const byId: CollectionWorld = { ...POSTS, useAsTitle: "id" };

    const { answer } = await read([byId], { locale: "en" });

    expect(answer?.docs?.map((doc) => doc.title)).toEqual([null, null, null]);
  });

  it("gives the id as a string", async () => {
    const numbered: CollectionWorld = { ...POSTS, docs: [{ id: 7, title: { en: "Seven" } }] };

    const { answer } = await read([numbered], { locale: "en" });

    expect(answer?.docs).toEqual([{ id: "7", title: "Seven" }]);
  });

  it("gives docs null, with the real total, when more match than one request may name", async () => {
    const { answer } = await read([POSTS], { locale: "en" }, {}, 2);

    expect(answer).toEqual({ total: 3, docs: null });
  });

  it("gives the documents when exactly as many match as one request may name", async () => {
    const { answer } = await read([POSTS], { locale: "en" }, {}, 3);

    expect(answer?.docs).toHaveLength(3);
  });

  it("asks the host for the list's own read: drafts, no fallback locale, the caller's access, no trash", async () => {
    const { find } = await read([POSTS], { locale: "de", sort: "title" });

    const [args] = find.mock.calls[0];
    expect(args).toMatchObject({
      collection: "posts",
      draft: true,
      fallbackLocale: false,
      locale: "de",
      overrideAccess: false,
      user: { id: "anna" },
      sort: "title",
      depth: 0,
    });
    expect(args).not.toHaveProperty("trash");
  });

  it("ANDs the search into the caller's where, over the collection's searchable fields", async () => {
    const searchable: CollectionWorld = { ...POSTS, listSearchableFields: ["title"] };

    const { answer } = await read([searchable], {
      locale: "en",
      search: "a",
      where: { id: { not_equals: "1" } },
    });

    expect(answer?.docs?.map((doc) => doc.id)).toEqual(["2", "3"]);
  });
});

describe("what the route refuses", () => {
  it("refuses a locale the project does not configure", async () => {
    const { response, find } = await read([POSTS], { locale: "xx" });

    expect(response.status).toBe(400);
    expect(find).not.toHaveBeenCalled();
  });

  it("refuses a body that names no locale", async () => {
    const { response } = await read([POSTS], {});

    expect(response.status).toBe(400);
  });

  it("refuses a search longer than the list could have sent", async () => {
    const { response } = await read([POSTS], { locale: "en", search: "x".repeat(501) });

    expect(response.status).toBe(400);
  });

  it("refuses a collection the plugin does not translate", async () => {
    const { response, find } = await read([POSTS], { locale: "en" }, { slug: "invoices" });

    expect(response.status).toBe(400);
    expect(find).not.toHaveBeenCalled();
  });

  it("answers 400 for a where on a field that cannot be queried", async () => {
    const guarded: CollectionWorld = { ...POSTS, rejectsField: "secret" };

    const { response } = await read([guarded], {
      locale: "en",
      where: { secret: { equals: "x" } },
    });

    expect(response.status).toBe(400);
  });
});

describe("the asked locale reaches the host's base filter", () => {
  const hidesGermanOnly: CollectionWorld = {
    ...POSTS,
    baseListFilter: (args) => {
      const { req } = args as { req: { locale?: string } };
      return req.locale === "de" ? { id: { not_equals: "2" } } : null;
    },
  };

  it("filters for the asked locale although the request's own locale is the default", async () => {
    const asked = await read([hidesGermanOnly], { locale: "de" }, { localeOfTheUrl: "en" });
    const shownInEnglish = await read(
      [hidesGermanOnly],
      { locale: "en" },
      { localeOfTheUrl: "en" }
    );

    expect(asked.answer?.docs?.map((doc) => doc.id)).toEqual(["1", "3"]);
    expect(shownInEnglish.answer?.docs?.map((doc) => doc.id)).toEqual(["1", "2", "3"]);
  });

  it("filters for the asked locale although the request's own locale is another one", async () => {
    const { answer } = await read([hidesGermanOnly], { locale: "en" }, { localeOfTheUrl: "de" });

    expect(answer?.docs?.map((doc) => doc.id)).toEqual(["1", "2", "3"]);
  });
});

describe("a second collection needs no new code", () => {
  it("reads each collection's own config: its title field, base filter and drafts", async () => {
    const pages: CollectionWorld = {
      slug: "pages",
      useAsTitle: "title",
      baseListFilter: () => ({ id: { not_equals: "p1" } }),
      docs: [
        { id: "p1", title: { en: "Hidden" } },
        { id: "p2", title: { en: "Old" }, draftTitle: { en: "Draft name" } },
      ],
    };

    const { answer } = await read([POSTS, pages], { locale: "en" }, { slug: "pages" });

    expect(answer).toEqual({ total: 1, docs: [{ id: "p2", title: "Draft name" }] });
  });
});
