import type { CollectionConfig, Payload, PayloadRequest } from "payload";

import { createLocalReq } from "payload";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { VeRowOperation } from "../../src/shared/protocol";

import {
  VE_FIELD_EDIT_PATH,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPTIONS_PATH,
} from "../../src/shared/protocol";

import { withoutMarker } from "../../src/shared/stegaText";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, signIn } from "../support/unsavedRichTextRequests";
import { withBody } from "../support/accessPolicy";

type Answer = { status: number; body: Record<string, unknown> };

type Related = { relationTo: string; value: number | string } | null | undefined;

type NavItem = {
  id: string;
  label?: string;
  author?: number | string | null;
  authors?: (number | string)[] | null;
  either?: Related;
  tags?: string[] | null;
  link?: { reference?: Related; label?: string };
};

const HEADERS = "headers";

const EITHER = ["authors", "plainAuthors"];

const headers: CollectionConfig = {
  slug: HEADERS,
  fields: [
    {
      name: "navItems",
      type: "array",
      fields: [
        { name: "label", type: "text" },
        {
          name: "link",
          type: "group",
          fields: [
            { name: "label", type: "text" },
            { name: "reference", type: "relationship", relationTo: EITHER },
          ],
        },
        { name: "either", type: "relationship", relationTo: EITHER },
        { name: "author", type: "relationship", relationTo: "authors" },
        { name: "authors", type: "relationship", hasMany: true, relationTo: "authors" },
        { name: "photo", type: "upload", relationTo: "media" },
        { name: "tags", type: "text", hasMany: true },
      ],
    },
  ],
  versions: { drafts: { autosave: true } },
};

const unlabeledFirst = ({ value }: { value?: unknown }) =>
  Array.isArray(value)
    ? [...value].sort((one, other) => Number(Boolean(one.label)) - Number(Boolean(other.label)))
    : value;

const germanSaves = { denied: false, fail: false };

const notes: CollectionConfig = {
  slug: "notes",
  access: { update: ({ req }) => !germanSaves.denied || req.locale !== "de" },
  hooks: {
    beforeChange: [
      ({ data, req }) => {
        if (germanSaves.fail && req.locale === "de") throw new Error("The German draft is down");
        return data;
      },
    ],
  },
  fields: [
    { name: "title", type: "text" },
    {
      name: "links",
      type: "array",
      fields: [
        { name: "label", type: "text", localized: true },
        { access: { read: () => false }, name: "secret", type: "text" },
        { hidden: true, name: "concealed", type: "text" },
      ],
    },
    {
      name: "byTitle",
      type: "blocks",
      blocks: [
        { slug: "plain", fields: [{ name: "text", type: "text" }] },
        { slug: "special", fields: [{ name: "text", type: "text" }] },
      ],
      filterOptions: ({ data }) => (data?.title === "Locked" ? ["plain"] : true),
    },
    {
      name: "perLocale",
      type: "array",
      fields: [{ name: "label", type: "text" }],
      localized: true,
    },
    {
      name: "sorted",
      type: "array",
      fields: [{ name: "label", type: "text" }],
      hooks: { beforeChange: [unlabeledFirst] },
    },
  ],
  versions: { drafts: true },
};

const related = (held: Related): Related =>
  held ? { relationTo: held.relationTo, value: held.value } : null;

describe("the rows of a document that hold relationships, changed without a form", () => {
  let payload: Payload;
  let editor: Headers;
  let headerId: string;
  let authorId: number | string;
  let otherAuthorId: number | string;

  const post = async (path: string, body: unknown): Promise<Answer> => {
    const endpoint = payload.config.endpoints.find((candidate) => candidate.path === path);
    const { user } = await payload.auth({ headers: editor });
    const sent = new Headers(editor);
    sent.set("Content-Type", "application/json");
    const req = await createLocalReq(
      { req: { headers: sent } as Partial<PayloadRequest>, user: user ?? undefined },
      payload
    );
    withBody(req, JSON.stringify(body));
    const response = (await endpoint!.handler(req)) as Response;
    return { body: (await response.json()) as Record<string, unknown>, status: response.status };
  };

  const field = () => ({
    collectionSlug: HEADERS,
    docId: headerId,
    kind: "collection",
    locale: "en",
    path: "navItems",
  });

  const operate = async (operation: VeRowOperation) => {
    const { body } = await post(VE_ROW_OPTIONS_PATH, field());
    const base = (body.options as { rowIds: string[] }).rowIds;
    const answer = await post(VE_ROW_OPERATION_PATH, { ...field(), base, operation });
    expect(answer.body).toMatchObject({ ok: true });
    return answer.body;
  };

  const navItems = async (): Promise<NavItem[]> => {
    const header = await payload.findByID({
      collection: HEADERS as never,
      depth: 0,
      draft: true,
      id: headerId,
    });
    return (header as unknown as { navItems: NavItem[] }).navItems;
  };

  const heldBy = (items: readonly NavItem[]) =>
    Object.fromEntries(
      items.map(({ author, authors, either, id, link, tags }) => [
        id,
        {
          author: author ?? null,
          authors: authors ?? [],
          either: related(either),
          reference: related(link?.reference),
          tags: tags ?? [],
        },
      ])
    );

  const toAuthor = () => ({ relationTo: "authors", value: authorId });

  const toPlainAuthor = () => ({ relationTo: "plainAuthors", value: otherAuthorId });

  beforeAll(async () => {
    payload = await startRealPayload({
      collections: [headers, notes],
      name: "rows-with-relations",
      plugin: { inlineEditing: true, instantPreview: true },
    });
    editor = await signIn(payload, EDITOR);
    authorId = (
      await payload.create({ collection: "authors" as never, data: { name: "Ada" } as never })
    ).id;
    otherAuthorId = (
      await payload.create({ collection: "plainAuthors" as never, data: { name: "Bo" } as never })
    ).id;
  }, START_TIMEOUT_MS);

  beforeEach(async () => {
    const header = await payload.create({
      collection: HEADERS as never,
      data: {
        _status: "published",
        navItems: [
          { id: "product", label: "Product", link: { label: "Product" } },
          {
            author: authorId,
            authors: [authorId],
            either: toPlainAuthor(),
            id: "features",
            label: "Features",
            link: { label: "Features", reference: toAuthor() },
            tags: ["new", "hot"],
          },
          { id: "solutions", label: "Solutions", link: { label: "Solutions" } },
          {
            id: "pricing",
            label: "Pricing",
            link: { label: "Pricing", reference: toPlainAuthor() },
          },
        ],
      } as never,
    });
    headerId = String(header.id);
  });

  afterEach(async () => {
    await payload.delete({ collection: HEADERS as never, id: headerId });
  });

  afterAll(async () => {
    await payload.db.destroy?.();
  });

  const EMPTY = { author: null, authors: [], either: null, reference: null, tags: [] };

  const ofFeatures = () => ({
    author: authorId,
    authors: [authorId],
    either: toPlainAuthor(),
    reference: toAuthor(),
    tags: ["new", "hot"],
  });

  const ofPricing = () => ({ ...EMPTY, reference: toPlainAuthor() });

  it("keeps every relationship with its row through one move after the other, in the draft the autosave writes over", async () => {
    await operate({ by: -1, rowId: "features", type: "move" });
    await operate({ by: 1, rowId: "features", type: "move" });
    await operate({ by: 1, rowId: "features", type: "move" });
    await operate({ by: -1, rowId: "pricing", type: "move" });

    const items = await navItems();
    expect(items.map(({ id }) => id)).toEqual(["product", "solutions", "pricing", "features"]);
    expect(heldBy(items)).toEqual({
      features: ofFeatures(),
      pricing: ofPricing(),
      product: EMPTY,
      solutions: EMPTY,
    });
  });

  it("gives a new row no relationship of the row that was at its place", async () => {
    await operate({ by: 1, rowId: "product", type: "move" });
    const { newRowId } = await operate({ beside: "features", side: "before", type: "add" });
    const added = await operate({ beside: "pricing", side: "before", type: "add" });

    expect(heldBy(await navItems())).toEqual({
      [String(added.newRowId)]: EMPTY,
      [String(newRowId)]: EMPTY,
      features: ofFeatures(),
      pricing: ofPricing(),
      product: EMPTY,
      solutions: EMPTY,
    });
  });

  it("copies a row with its relationships, and leaves those of the rows after it where they were", async () => {
    await operate({ by: 1, rowId: "product", type: "move" });
    const { newRowId } = await operate({ rowId: "features", type: "duplicate" });
    const again = await operate({ rowId: "pricing", type: "duplicate" });

    expect(heldBy(await navItems())).toEqual({
      [String(again.newRowId)]: ofPricing(),
      [String(newRowId)]: ofFeatures(),
      features: ofFeatures(),
      pricing: ofPricing(),
      product: EMPTY,
      solutions: EMPTY,
    });
  });

  it("removes a row and puts it back with its relationships, the others untouched", async () => {
    await operate({ by: 1, rowId: "product", type: "move" });
    const { restoreToken } = await operate({ rowId: "features", type: "remove" });
    expect(heldBy(await navItems())).toEqual({
      pricing: ofPricing(),
      product: EMPTY,
      solutions: EMPTY,
    });

    await operate({ token: String(restoreToken), type: "restore" });

    expect(heldBy(await navItems())).toEqual({
      features: ofFeatures(),
      pricing: ofPricing(),
      product: EMPTY,
      solutions: EMPTY,
    });
  });

  it("keeps every relationship with its row when a text of a row is saved after the rows were moved", async () => {
    await operate({ by: -1, rowId: "features", type: "move" });
    await operate({ by: -1, rowId: "pricing", type: "move" });

    const saved = await post(VE_FIELD_EDIT_PATH, {
      collectionSlug: HEADERS,
      docId: headerId,
      key: "navItems.solutions.label",
      kind: "collection",
      locale: "en",
      value: "Answers",
    });

    const items = await navItems();
    expect(saved.status).toBe(200);
    expect(withoutMarker(items.find(({ id }) => id === "solutions")?.label ?? "")).toBe("Answers");
    expect(heldBy(items)).toEqual({
      features: ofFeatures(),
      pricing: ofPricing(),
      product: EMPTY,
      solutions: EMPTY,
    });
  });

  describe("in a document of several locales, with fields the editor may not read", () => {
    let noteId: string;

    const of = (path: string, locale = "en") => ({
      collectionSlug: "notes",
      docId: noteId,
      kind: "collection",
      locale,
      path,
    });

    const rowsKnown = async (target: object): Promise<string[]> => {
      const { body } = await post(VE_ROW_OPTIONS_PATH, target);
      return (body.options as { rowIds: string[] } | null)?.rowIds ?? [];
    };

    const run = async (target: object, operation: VeRowOperation, extra: object = {}) =>
      post(VE_ROW_OPERATION_PATH, {
        ...target,
        base: await rowsKnown(target),
        operation,
        ...extra,
      });

    const stored = async (locale = "en") =>
      (await payload.findByID({
        collection: "notes" as never,
        context: { visualEditing: false },
        depth: 0,
        draft: true,
        fallbackLocale: false,
        id: noteId,
        locale: locale as never,
        showHiddenFields: true,
      })) as unknown as Record<string, Record<string, unknown>[]>;

    beforeEach(async () => {
      const note = await payload.create({
        collection: "notes" as never,
        data: {
          _status: "published",
          byTitle: [{ blockType: "special", id: "s-1", text: "Special" }],
          links: [
            { concealed: "kept-concealed", id: "l-1", label: "Home", secret: "kept-secret" },
            { id: "l-2", label: "About" },
          ],
          perLocale: [{ id: "p-1", label: "English only" }],
          sorted: [{ id: "x-1", label: "A" }],
          title: "Note",
        } as never,
        locale: "en" as never,
      });
      noteId = String(note.id);
      const inEnglish = await stored();
      await payload.update({
        collection: "notes" as never,
        data: {
          links: inEnglish.links?.map((link) =>
            link.id === "l-1" ? { ...link, label: "Start" } : { ...link, label: "Ueber" }
          ),
        } as never,
        draft: true,
        id: noteId,
        locale: "de" as never,
      });
    });

    afterEach(async () => {
      germanSaves.denied = false;
      await payload.delete({ collection: "notes" as never, id: noteId });
    });

    it("answers a token for a removed row that shows nothing the row held, and puts back what the editor may not read", async () => {
      const removed = await run(of("links"), { rowId: "l-1", type: "remove" });
      const token = String(removed.body.restoreToken);
      const readable = `${token}\n${Buffer.from(token, "base64url").toString("latin1")}`;

      for (const held of ["kept-secret", "kept-concealed", "Home", "Start", "secret", "l-1"]) {
        expect(readable).not.toContain(held);
      }

      const restored = await run(of("links"), { token, type: "restore" });

      expect(restored.body).toMatchObject({ ok: true, rowIds: ["l-1", "l-2"] });
      expect((await stored()).links?.[0]).toMatchObject({
        concealed: "kept-concealed",
        label: "Home",
        secret: "kept-secret",
      });
    });

    it("puts a removed row back with its values of every locale, and leaves the other rows of every locale as they were", async () => {
      const removed = await run(of("links"), { rowId: "l-1", type: "remove" });
      expect((await stored("de")).links?.map(({ id }) => id)).toEqual(["l-2"]);

      await run(of("links"), { token: String(removed.body.restoreToken), type: "restore" });

      expect((await stored("de")).links).toMatchObject([
        { id: "l-1", label: "Start" },
        { id: "l-2", label: "Ueber" },
      ]);
      expect((await stored("en")).links).toMatchObject([
        { id: "l-1", label: "Home" },
        { id: "l-2", label: "About" },
      ]);
    });

    it("leaves a translation unrestored when the editor cannot update that locale", async () => {
      const removed = await run(of("links"), { rowId: "l-1", type: "remove" });
      germanSaves.denied = true;

      const restored = await run(of("links"), {
        token: String(removed.body.restoreToken),
        type: "restore",
      });

      expect(restored.body).toMatchObject({ inOneLocaleOnly: true, ok: true });
      expect((await stored("en")).links?.[0]).toMatchObject({ id: "l-1", label: "Home" });
      expect((await stored("de")).links?.[0]?.label).not.toBe("Start");
    });

    it("says the row is back in this locale alone when another locale could not take it back, keeping it here", async () => {
      const removed = await run(of("links"), { rowId: "l-1", type: "remove" });
      germanSaves.fail = true;
      try {
        const restored = await run(of("links"), {
          token: String(removed.body.restoreToken),
          type: "restore",
        });

        expect(restored.body).toMatchObject({ inOneLocaleOnly: true, ok: true });
      } finally {
        germanSaves.fail = false;
      }
      expect((await stored("en")).links).toMatchObject([
        { id: "l-1", label: "Home" },
        { id: "l-2", label: "About" },
      ]);
      expect((await stored("de")).links?.[0]?.label).not.toBe("Start");
    });

    it("opens a token for the user and the field it was made for alone", async () => {
      const removed = await run(of("links"), { rowId: "l-1", type: "remove" });
      const token = String(removed.body.restoreToken);

      const elsewhere = await run(of("sorted"), { token, type: "restore" });
      const inGerman = await run(of("links", "de"), { token, type: "restore" });

      expect([elsewhere.status, inGerman.status]).toEqual([412, 412]);
    });

    it("asks the filter of a blocks field with the whole document, for adding, copying and the blocks it offers", async () => {
      await payload.update({
        collection: "notes" as never,
        data: { title: "Locked" } as never,
        draft: true,
        id: noteId,
      });

      const { body } = await post(VE_ROW_OPTIONS_PATH, of("byTitle"));
      const added = await run(of("byTitle"), {
        beside: "s-1",
        blockType: "special",
        side: "after",
        type: "add",
      });
      const copied = await run(of("byTitle"), { rowId: "s-1", type: "duplicate" });
      const allowed = await run(of("byTitle"), {
        beside: "s-1",
        blockType: "plain",
        side: "after",
        type: "add",
      });

      expect(
        (body.options as { blocks: { slug: string }[] }).blocks.map(({ slug }) => slug)
      ).toEqual(["plain"]);
      expect([added.status, copied.status]).toEqual([422, 422]);
      expect(allowed.body).toMatchObject({ ok: true });
      expect((await stored()).byTitle).toHaveLength(2);
    });

    it("refuses an operation that does not say which rows the page knew", async () => {
      const answer = await post(VE_ROW_OPERATION_PATH, {
        ...of("links"),
        operation: { rowId: "l-1", type: "duplicate" },
      });

      expect(answer.status).toBe(400);
      expect((await stored()).links).toHaveLength(2);
    });

    it("answers an operation sent twice under one id once, with the answer it gave", async () => {
      const base = await rowsKnown(of("links"));
      const sent = {
        ...of("links"),
        base,
        operation: { rowId: "l-2", type: "duplicate" },
        operationId: "one-click",
      };

      const first = await post(VE_ROW_OPERATION_PATH, sent);
      const again = await post(VE_ROW_OPERATION_PATH, sent);

      expect(first.body).toMatchObject({ ok: true });
      expect(again.body).toEqual(first.body);
      expect((await stored()).links).toHaveLength(3);
    });

    it("offers no operation on rows the page shows from the fallback locale, which the locale asked for does not hold", async () => {
      const inEnglish = await post(VE_ROW_OPTIONS_PATH, of("perLocale"));
      const inGerman = await post(VE_ROW_OPTIONS_PATH, of("perLocale", "de"));

      expect(inEnglish.body.options).toMatchObject({ canUpdate: true, rowIds: ["p-1"] });
      expect(inGerman.body.options).toMatchObject({ canUpdate: false, rowIds: [] });
    });

    it("answers the rows as they were saved when a hook of the field put them in another order", async () => {
      const { body } = await run(of("sorted"), { beside: "x-1", side: "after", type: "add" });

      expect(body).toMatchObject({ ok: true, rowIds: [body.newRowId, "x-1"] });
      expect((await stored()).sorted?.map(({ id }) => id)).toEqual([body.newRowId, "x-1"]);
    });
  });
});
