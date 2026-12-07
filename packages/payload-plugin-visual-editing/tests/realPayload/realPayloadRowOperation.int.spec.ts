import type {
  Access,
  Block,
  CollectionConfig,
  GlobalConfig,
  Payload,
  PayloadRequest,
} from "payload";

import { BlocksFeature, lexicalEditor } from "@payloadcms/richtext-lexical";
import { createLocalReq } from "payload";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { VeRowOperation } from "../../src/shared/protocol";

import { RESTORE_TOKEN_LIMIT_BYTES } from "../../src/server/rowOperation/restoreToken";
import { VE_ROW_OPERATION_PATH, VE_ROW_OPTIONS_PATH } from "../../src/shared/protocol";
import { withoutMarker } from "../../src/shared/stegaText";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { richText } from "../support/realPayload";
import { EDITOR, READER, signIn, WRITER } from "../support/unsavedRichTextRequests";
import { withBody } from "../support/accessPolicy";

type Row = Record<string, unknown> & { id: string };

type Answer = { status: number; body: Record<string, unknown>; timing: string };

const SITES = "sites";

const everyoneButTheReader: Access = ({ req }) => req.user?.email !== READER.email;

const HIDDEN = { name: "_hidden", type: "checkbox" } as const;

const noteBlock: Block = {
  slug: "note",
  admin: { group: "Text" },
  fields: [
    { defaultValue: "Default text", name: "text", type: "text" },
    HIDDEN,
    { name: "items", type: "array", fields: [{ name: "label", type: "text" }, HIDDEN] },
  ],
};

const plainBlock: Block = { slug: "plain", fields: [{ name: "title", type: "text" }] };

const everyoneButTheWriter = ({ req }: { req: PayloadRequest }) => req.user?.email !== WRITER.email;

const sealedBlock: Block = {
  slug: "sealed",
  fields: [
    { name: "title", type: "text" },
    { ...HIDDEN, access: { update: everyoneButTheWriter } },
    {
      editor: lexicalEditor({
        features: ({ defaultFeatures }) => [
          ...defaultFeatures,
          BlocksFeature({
            blocks: [{ slug: "callout", fields: [{ name: "text", type: "text" }] }],
          }),
        ],
      }),
      name: "story",
      type: "richText",
    },
  ],
};

const storyWithABlock = () => {
  const story = richText("Read this");
  story.root.children.push({
    fields: { blockName: "", blockType: "callout", id: "node-of-the-row", text: "Mind" },
    format: "",
    type: "block",
    version: 2,
  } as never);
  return story;
};

const sites: CollectionConfig = {
  slug: SITES,
  access: { update: everyoneButTheReader },
  fields: [
    { name: "title", type: "text" },
    { name: "layout", type: "blocks", blocks: [noteBlock, plainBlock], maxRows: 5 },
    { name: "localizedLayout", type: "blocks", blocks: [plainBlock], localized: true },
    { name: "pinned", type: "array", fields: [{ name: "label", type: "text" }], minRows: 1 },
    {
      admin: { readOnly: true },
      name: "locked",
      type: "array",
      fields: [{ name: "label", type: "text" }],
    },
    { name: "filtered", type: "blocks", blocks: [noteBlock, plainBlock], filterOptions: ["plain"] },
    {
      name: "filteredOnTheClient",
      type: "blocks",
      blocks: [noteBlock, plainBlock],
      filterOptions: ({ id }) => {
        if (id !== undefined) throw new Error("This filter fails for a stored document");
        return true;
      },
    },
    { name: "sealedRows", type: "blocks", blocks: [sealedBlock] },
    {
      access: { update: everyoneButTheWriter },
      name: "guarded",
      type: "array",
      fields: [{ name: "label", type: "text" }],
    },
  ],
  versions: { drafts: true },
};

const autosaved: CollectionConfig = {
  slug: "autosaved",
  fields: [{ name: "lines", type: "array", fields: [{ name: "label", type: "text" }] }],
  versions: { drafts: { autosave: true } },
};

const unreadHiding: CollectionConfig = {
  slug: "unread-hiding",
  fields: [
    {
      name: "lines",
      type: "array",
      fields: [
        { name: "label", type: "text" },
        { ...HIDDEN, access: { read: () => false } },
      ],
    },
  ],
  versions: { drafts: true },
};

const theEditorAlone: Access = ({ req }) => req.user?.email === EDITOR.email;

const vault: CollectionConfig = {
  slug: "vault",
  access: { read: theEditorAlone, update: theEditorAlone },
  fields: [{ name: "items", type: "array", fields: [{ name: "label", type: "text" }] }],
  versions: { drafts: true },
};

const memos: CollectionConfig = {
  slug: "memos",
  fields: [{ name: "lines", type: "array", fields: [{ name: "label", type: "text" }] }],
};

const menu: GlobalConfig = {
  slug: "menu",
  fields: [{ name: "links", type: "array", fields: [{ name: "label", type: "text" }] }],
  versions: { drafts: true },
};

const TEMPLATE = {
  blockType: "note",
  data: { items: [{ label: "From the template" }], secret: "never told", text: "Templated" },
  id: "t-note",
  label: "A note",
};

const idsOf = (rows: readonly Row[] | undefined) => (rows ?? []).map(({ id }) => id);

describe("row operations on a document without an open form", () => {
  let payload: Payload;
  let editor: Headers;
  let reader: Headers;
  let writer: Headers;
  let siteId: string;

  const post = async (
    path: string,
    body: unknown,
    headers: Headers | null = editor
  ): Promise<Answer> => {
    const endpoint = payload.config.endpoints.find((candidate) => candidate.path === path);
    const user = headers ? (await payload.auth({ headers })).user : null;
    const sent = new Headers(headers ?? undefined);
    sent.set("Content-Type", "application/json");
    const req = await createLocalReq(
      { req: { headers: sent } as Partial<PayloadRequest>, user: user ?? undefined },
      payload
    );
    withBody(req, JSON.stringify(body));
    const response = (await endpoint!.handler(req)) as Response;
    return {
      body: (await response.json()) as Record<string, unknown>,
      status: response.status,
      timing: response.headers.get("Server-Timing") ?? "",
    };
  };

  const fieldOf = (path: string, extra: object = {}) => ({
    collectionSlug: SITES,
    docId: siteId,
    kind: "collection",
    locale: "en",
    path,
    ...extra,
  });

  const rowsKnownOf = async (field: object): Promise<string[]> => {
    const { body } = await post(VE_ROW_OPTIONS_PATH, field);
    return (body.options as { rowIds: string[] } | null)?.rowIds ?? [];
  };

  const operate = async (
    operation: VeRowOperation,
    field: object = fieldOf("layout"),
    headers: Headers | null = editor,
    extra: object = {}
  ) =>
    post(
      VE_ROW_OPERATION_PATH,
      { ...field, base: await rowsKnownOf(field), ...extra, operation },
      headers
    );

  const draft = async (locale = "en") => {
    const read = await payload.findByID({
      collection: SITES as never,
      depth: 0,
      draft: true,
      id: siteId,
      locale: locale as never,
    });
    return JSON.parse(JSON.stringify(read), (_name, value: unknown) =>
      typeof value === "string" ? withoutMarker(value) : value
    ) as Record<string, Row[]>;
  };

  beforeAll(async () => {
    payload = await startRealPayload({
      collections: [sites, memos, autosaved, unreadHiding, vault],
      globals: [menu],
      name: "row-operation",
      plugin: {
        blockTemplates: () => [TEMPLATE],
        inlineEditing: true,
        instantPreview: true,
        rowVisibilityField: "_hidden",
      },
    });
    editor = await signIn(payload, EDITOR);
    reader = await signIn(payload, READER);
    writer = await signIn(payload, WRITER);
  }, START_TIMEOUT_MS);

  beforeEach(async () => {
    const site = await payload.create({
      collection: SITES as never,
      data: {
        _status: "published",
        layout: [
          { blockType: "note", id: "a", items: [{ id: "a-1", label: "One" }], text: "A" },
          { blockType: "plain", id: "b", title: "B" },
          { _hidden: true, blockType: "note", id: "c", text: "C" },
        ],
        localizedLayout: [{ blockType: "plain", id: "en-1", title: "English" }],
        locked: [{ id: "l-1", label: "Locked" }],
        filtered: [{ blockType: "plain", id: "f-1", title: "Filtered" }],
        guarded: [{ id: "g-1", label: "Guarded" }],
        sealedRows: [{ blockType: "sealed", id: "s-1", story: storyWithABlock(), title: "Sealed" }],
        pinned: [{ id: "p-1", label: "Pinned" }],
        title: "Site",
      } as never,
      locale: "en",
    });
    siteId = String(site.id);
  });

  afterEach(async () => {
    await payload.delete({ collection: SITES as never, id: siteId });
  });

  afterAll(async () => {
    await payload.db.destroy?.();
  });

  describe("the options of a field", () => {
    it("tell its rows, its limits, its blocks and which rows can be hidden and are", async () => {
      const { body, status } = await post(VE_ROW_OPTIONS_PATH, fieldOf("layout"));

      expect(status).toBe(200);
      expect(body.options).toEqual({
        addsRows: true,
        blocks: [
          { group: "Text", label: "Note", slug: "note" },
          { label: "Plain", slug: "plain" },
        ],
        canUpdate: true,
        hidableRowIds: ["a", "c"],
        hiddenRowIds: ["c"],
        isSortable: true,
        kind: "blocks",
        maxRows: 5,
        minRows: 0,
        readOnly: false,
        rowIds: ["a", "b", "c"],
      });
    });

    it("tell the rows of an array inside a row, by the ids of its rows or by the path the page rendered", async () => {
      const byKey = await post(
        VE_ROW_OPTIONS_PATH,
        fieldOf("layout.0.items", { key: "layout.a.items" })
      );
      const byPath = await post(VE_ROW_OPTIONS_PATH, fieldOf("layout.0.items"));

      expect(byKey.body.options).toMatchObject({
        hidableRowIds: ["a-1"],
        kind: "array",
        rowIds: ["a-1"],
      });
      expect(byPath.body.options).toEqual(byKey.body.options);
    });

    it("tell a reader, and anyone in a collection without drafts, that the rows cannot be changed", async () => {
      const memo = await payload.create({
        collection: "memos" as never,
        data: { lines: [{ label: "L" }] } as never,
      });
      const ofTheReader = await post(VE_ROW_OPTIONS_PATH, fieldOf("layout"), reader);
      const withoutDrafts = await post(VE_ROW_OPTIONS_PATH, {
        collectionSlug: "memos",
        docId: String(memo.id),
        kind: "collection",
        locale: "en",
        path: "lines",
      });

      expect(ofTheReader.body.options).toMatchObject({ canUpdate: false, hidableRowIds: [] });
      expect(withoutDrafts.body.options).toMatchObject({ canUpdate: false });
    });

    it("are none, with no row told, for a document the user may not read, and an operation on it is refused", async () => {
      const kept = await payload.create({
        collection: "vault" as never,
        data: {
          items: [
            { id: "v-one", label: "One" },
            { id: "v-two", label: "Two" },
          ],
        } as never,
      });
      const ofTheVault = {
        collectionSlug: "vault",
        docId: String(kept.id),
        kind: "collection",
        locale: "en",
        path: "items",
      };

      const ofTheEditor = await post(VE_ROW_OPTIONS_PATH, ofTheVault);
      const ofTheWriter = await post(VE_ROW_OPTIONS_PATH, ofTheVault, writer);
      const operated = await post(
        VE_ROW_OPERATION_PATH,
        {
          ...ofTheVault,
          base: ["v-one", "v-two"],
          operation: { by: 1, rowId: "v-one", type: "move" },
        },
        writer
      );

      expect(ofTheEditor.body.options).toMatchObject({ rowIds: ["v-one", "v-two"] });
      expect(ofTheWriter.status).toBe(200);
      expect(ofTheWriter.body.options).toBeNull();
      expect(JSON.stringify(ofTheWriter.body)).not.toContain("v-one");
      expect(operated.body.ok).not.toBe(true);
      expect(JSON.stringify(operated.body)).not.toContain("v-one");
    });

    it("are none for a page that names no locale in a project with locales, whose operations would all be refused", async () => {
      const withoutALocale = fieldOf("layout", { locale: undefined });

      const { body, status } = await post(VE_ROW_OPTIONS_PATH, withoutALocale);
      const operated = await post(VE_ROW_OPERATION_PATH, {
        ...withoutALocale,
        base: ["a", "b", "c"],
        operation: { by: 1, rowId: "a", type: "move" },
      });

      expect(status).toBe(200);
      expect(body.options).toBeNull();
      expect(operated.status).toBe(400);
    });

    it("are none for a field that holds no rows, and refused without a signed-in user", async () => {
      expect((await post(VE_ROW_OPTIONS_PATH, fieldOf("title"))).body.options).toBeNull();
      expect((await post(VE_ROW_OPTIONS_PATH, fieldOf("layout"), null)).status).toBe(401);
    });
  });

  it("moves a row in a draft of the document and leaves the published document as it was", async () => {
    const { body, status } = await operate({ by: 1, rowId: "a", type: "move" });

    expect(status).toBe(200);
    expect(body).toMatchObject({ ok: true, rowIds: ["b", "a", "c"] });
    expect(idsOf((await draft()).layout)).toEqual(["b", "a", "c"]);
    const published = (await payload.findByID({
      collection: SITES as never,
      depth: 0,
      id: siteId,
    })) as unknown as Record<string, Row[]>;
    expect(idsOf(published.layout)).toEqual(["a", "b", "c"]);
  });

  it("tells in Server-Timing how long each step of an operation took, and reads nothing again once the save shows the rows written", async () => {
    const { timing } = await operate({ by: 1, rowId: "a", type: "move" });

    const phases = timing.split(", ").map((entry) => entry.split(";")[0]);
    expect(new Set(phases)).toEqual(
      new Set(["access", "answer", "read", "rows", "save", "stored", "total"])
    );
    expect(phases).toHaveLength(7);
    expect(phases.slice(-4)).toEqual(["rows", "save", "answer", "total"]);
  });

  it("reads the draft again to confirm a write whose save answered without the field it wrote", async () => {
    const memo = await payload.create({
      collection: "unread-hiding" as never,
      data: { lines: [{ id: "l-1", label: "One" }] } as never,
      draft: true,
    });
    const lines = {
      collectionSlug: "unread-hiding",
      docId: String(memo.id),
      kind: "collection",
      locale: "en",
      path: "lines",
    };

    const { body, timing } = await operate(
      { hidden: true, rowId: "l-1", type: "setVisibility" },
      lines
    );

    expect(body).toMatchObject({ ok: true, rowIds: ["l-1"] });
    expect(timing).toContain("saved;dur=");
    const stored = (await payload.findByID({
      collection: "unread-hiding" as never,
      depth: 0,
      draft: true,
      id: memo.id,
      overrideAccess: true,
      showHiddenFields: true,
    })) as unknown as { lines: Row[] };
    expect(stored.lines[0]?._hidden).toBe(true);
  });

  it("adds a blank row with an id shaped as Payload's, and Payload fills the defaults of its block on the save", async () => {
    const { body } = await operate({ beside: "a", blockType: "note", side: "after", type: "add" });

    const { layout } = await draft();
    expect(body.newRowId).toMatch(/^[0-9a-f]{24}$/u);
    expect(idsOf(layout)).toEqual(["a", body.newRowId, "b", "c"]);
    expect(layout?.[1]).toMatchObject({ blockType: "note", text: "Default text" });
  });

  it("adds a row from a template the server looks up itself, and tells the page nothing the template holds", async () => {
    const { body } = await operate({
      beside: "c",
      blockType: "note",
      side: "after",
      templateId: "t-note",
      type: "add",
    });

    const added = (await draft()).layout?.[3] as Row & { items: Row[] };
    expect(added).toMatchObject({ blockType: "note", text: "Templated" });
    expect(added.items[0]).toMatchObject({ label: "From the template" });
    expect(added.items[0]?.id).toMatch(/^[0-9a-f]{24}$/u);
    expect(JSON.stringify(body)).not.toContain("Templated");
  });

  it("refuses a template it does not know or one of another block than the page asked for", async () => {
    const unknown = await operate({
      beside: "a",
      blockType: "note",
      side: "after",
      templateId: "t-x",
      type: "add",
    });
    const ofAnotherBlock = await operate({
      beside: "a",
      blockType: "plain",
      side: "after",
      templateId: "t-note",
      type: "add",
    });

    expect(unknown.status).toBe(422);
    expect(ofAnotherBlock.status).toBe(422);
    expect(idsOf((await draft()).layout)).toEqual(["a", "b", "c"]);
  });

  it("copies a row with ids of its own for the row and the rows inside it", async () => {
    const { body } = await operate({ rowId: "a", type: "duplicate" });

    const { layout } = await draft();
    const copy = layout?.[1] as Row & { items: Row[] };
    expect(copy.id).toBe(body.newRowId);
    expect(copy).toMatchObject({ blockType: "note", text: "A" });
    expect(copy.items[0]).toMatchObject({ label: "One" });
    expect(copy.items[0]?.id).not.toBe("a-1");
  });

  it("removes a row and puts it back for the token it answered, where it was and as it was", async () => {
    const removed = await operate({ rowId: "b", type: "remove" });
    expect(idsOf((await draft()).layout)).toEqual(["a", "c"]);
    expect(typeof removed.body.restoreToken).toBe("string");

    const restored = await operate({ token: String(removed.body.restoreToken), type: "restore" });

    expect(restored.body).toMatchObject({ newRowId: "b", ok: true });
    const { layout } = await draft();
    expect(idsOf(layout)).toEqual(["a", "b", "c"]);
    expect(layout?.[1]).toMatchObject({ blockType: "plain", title: "B" });
  });

  it("puts a removed row back as it was stored, with the fields the user may not update", async () => {
    await payload.update({
      collection: SITES as never,
      data: {
        sealedRows: [{ _hidden: true, blockType: "sealed", id: "s-1", title: "Sealed" }],
      } as never,
      draft: true,
      id: siteId,
    });
    const sealed = fieldOf("sealedRows");
    const removed = await operate({ rowId: "s-1", type: "remove" }, sealed, writer);
    expect(idsOf((await draft()).sealedRows)).toEqual([]);

    const restored = await operate(
      { token: String(removed.body.restoreToken), type: "restore" },
      sealed,
      writer
    );

    expect(restored.body).toMatchObject({ newRowId: "s-1", ok: true });
    expect((await draft()).sealedRows?.[0]).toMatchObject({
      _hidden: true,
      id: "s-1",
      title: "Sealed",
    });
  });

  it("puts back nothing for a token it did not sign, or one of another field", async () => {
    const removed = await operate({ rowId: "b", type: "remove" });
    const token = String(removed.body.restoreToken);
    const forged = `${Buffer.from(JSON.stringify({ after: null, field: "x", row: { blockType: "plain", id: "z" } })).toString("base64url")}.${token.split(".")[1]}`;

    expect((await operate({ token: forged, type: "restore" })).status).toBe(412);
    expect((await operate({ token, type: "restore" }, fieldOf("pinned"))).status).toBe(412);
    expect(idsOf((await draft()).layout)).toEqual(["a", "c"]);
  });

  it("hides and shows a row by the field the project named", async () => {
    await operate({ hidden: true, rowId: "a", type: "setVisibility" });
    expect((await draft()).layout?.[0]).toMatchObject({ _hidden: true });

    await operate({ hidden: false, rowId: "c", type: "setVisibility" });
    expect((await draft()).layout?.[2]).toMatchObject({ _hidden: false });

    const withoutTheField = await operate({ hidden: true, rowId: "b", type: "setVisibility" });
    expect(withoutTheField.status).toBe(422);
  });

  it("changes the rows of an array inside a row, found by the ids of its rows", async () => {
    const nested = fieldOf("layout.0.items", { key: "layout.a.items" });

    const { body } = await operate({ beside: "a-1", side: "after", type: "add" }, nested);

    const [first] = (await draft()).layout as (Row & { items: Row[] })[];
    expect(idsOf(first?.items)).toEqual(["a-1", body.newRowId]);
    expect(first).toMatchObject({ id: "a", text: "A" });
  });

  it("changes the rows of a localized field in the locale asked for alone", async () => {
    const inGerman = { ...fieldOf("localizedLayout"), locale: "de" };

    await operate({ beside: null, blockType: "plain", side: "after", type: "add" }, inGerman);

    expect((await draft("de")).localizedLayout).toHaveLength(1);
    expect(idsOf((await draft("en")).localizedLayout)).toEqual(["en-1"]);
  });

  it("changes the rows of a global with drafts", async () => {
    await payload.updateGlobal({
      data: { links: [{ id: "home", label: "Home" }] } as never,
      slug: "menu" as never,
    });
    const links = { collectionSlug: "menu", kind: "global", locale: "en", path: "links" };

    const { body } = await operate({ beside: "home", side: "after", type: "add" }, links);

    expect(body).toMatchObject({ ok: true });
    const stored = (await payload.findGlobal({
      draft: true,
      slug: "menu" as never,
    })) as unknown as { links: Row[] };
    expect(idsOf(stored.links)).toEqual(["home", body.newRowId]);
  });

  describe("is refused, with nothing saved", () => {
    it("as changed elsewhere when the rows are no longer the ones the page knew, or the row is gone", async () => {
      const stale = await operate({ by: 1, rowId: "a", type: "move" }, fieldOf("layout"), editor, {
        base: ["a", "c"],
      });
      const gone = await operate({ rowId: "gone", type: "remove" });

      expect(stale.status).toBe(412);
      expect(stale.body).toMatchObject({ ok: false, reason: "changed" });
      expect(gone.status).toBe(412);
      expect(idsOf((await draft()).layout)).toEqual(["a", "b", "c"]);
    });

    it("by a limit of the field, told as the page tells it for a form", async () => {
      await operate({ rowId: "a", type: "duplicate" });
      await operate({ rowId: "a", type: "duplicate" });

      const full = await operate({ rowId: "a", type: "duplicate" });
      const fewest = await operate({ rowId: "p-1", type: "remove" }, fieldOf("pinned"));
      const edge = await operate({ by: -1, rowId: "a", type: "move" });

      expect(full).toMatchObject({ body: { ok: false, refusal: "limit" }, status: 200 });
      expect(fewest.body).toMatchObject({ ok: false, refusal: "limit" });
      expect(edge.body).toMatchObject({ ok: false, refusal: "edge" });
      expect((await draft()).layout).toHaveLength(5);
    });

    it("for a block the field does not take, a field that is read-only in the admin and a field without rows", async () => {
      const banner = await operate({
        beside: "a",
        blockType: "banner",
        side: "after",
        type: "add",
      });
      const locked = await operate({ rowId: "l-1", type: "remove" }, fieldOf("locked"));
      const noRows = await operate({ rowId: "x", type: "remove" }, fieldOf("title"));

      expect([banner.status, locked.status, noRows.status]).toEqual([422, 422, 422]);
      expect((await draft()).locked).toHaveLength(1);
    });

    it("for a reader, for someone not signed in and in a collection without drafts", async () => {
      const memo = await payload.create({
        collection: "memos" as never,
        data: { lines: [{ id: "x", label: "L" }] } as never,
      });
      const ofTheReader = await operate({ rowId: "b", type: "remove" }, fieldOf("layout"), reader);
      const signedOut = await operate({ rowId: "b", type: "remove" }, fieldOf("layout"), null);
      const withoutDrafts = await operate(
        { rowId: "x", type: "remove" },
        {
          collectionSlug: "memos",
          docId: String(memo.id),
          kind: "collection",
          locale: "en",
          path: "lines",
        }
      );

      expect(ofTheReader.status).toBe(403);
      expect(signedOut.status).toBe(401);
      expect(withoutDrafts.status).toBe(409);
      expect(withoutDrafts.body).toMatchObject({ ok: false, reason: "no-drafts" });
      expect(idsOf((await draft()).layout)).toEqual(["a", "b", "c"]);
    });

    it("for a body it cannot read", async () => {
      const unreadable = await post(VE_ROW_OPERATION_PATH, {
        ...fieldOf("layout"),
        operation: { type: "paint" },
      });

      expect(unreadable.status).toBe(400);
    });
  });

  describe("what the user may do with the field", () => {
    it("offers and takes only the blocks the filter of the field lets through", async () => {
      const { body } = await post(VE_ROW_OPTIONS_PATH, fieldOf("filtered"));
      const filteredOut = await operate(
        { beside: "f-1", blockType: "note", side: "after", type: "add" },
        fieldOf("filtered")
      );
      const allowed = await operate(
        { beside: "f-1", blockType: "plain", side: "after", type: "add" },
        fieldOf("filtered")
      );

      expect(
        (body.options as { blocks: { slug: string }[] }).blocks.map(({ slug }) => slug)
      ).toEqual(["plain"]);
      expect(filteredOut.status).toBe(422);
      expect(allowed.body).toMatchObject({ ok: true });
      expect((await draft()).filtered).toHaveLength(2);
    });

    it("offers no block and takes none in a field whose filter fails on the server, since nothing else checks a draft", async () => {
      const { body } = await post(VE_ROW_OPTIONS_PATH, fieldOf("filteredOnTheClient"));
      const added = await operate(
        { beside: null, blockType: "note", side: "after", type: "add" },
        fieldOf("filteredOnTheClient")
      );

      expect((body.options as { blocks: unknown[] }).blocks).toEqual([]);
      expect(added.status).toBe(422);
      expect((await draft()).filteredOnTheClient ?? []).toHaveLength(0);
    });

    it("tells a user who may not update the field that its rows cannot be changed, and refuses before it writes", async () => {
      const options = await post(VE_ROW_OPTIONS_PATH, fieldOf("guarded"), writer);
      const refused = await operate(
        { rowId: "g-1", type: "duplicate" },
        fieldOf("guarded"),
        writer
      );
      const ofTheEditor = await post(VE_ROW_OPTIONS_PATH, fieldOf("guarded"));

      expect(options.body.options).toMatchObject({ canUpdate: false });
      expect(refused.status).toBe(422);
      expect(ofTheEditor.body.options).toMatchObject({ canUpdate: true });
      expect((await draft()).guarded).toHaveLength(1);
    });

    it("offers no hiding to a user who may not update the field that hides a row, and refuses it", async () => {
      const ofTheWriter = await post(VE_ROW_OPTIONS_PATH, fieldOf("sealedRows"), writer);
      const ofTheEditor = await post(VE_ROW_OPTIONS_PATH, fieldOf("sealedRows"));
      const refused = await operate(
        { hidden: true, rowId: "s-1", type: "setVisibility" },
        fieldOf("sealedRows"),
        writer
      );

      expect(ofTheWriter.body.options).toMatchObject({ canUpdate: true, hidableRowIds: [] });
      expect(ofTheEditor.body.options).toMatchObject({ hidableRowIds: ["s-1"] });
      expect(refused.status).toBe(422);
    });
  });

  it("gives the blocks in the rich text of a copy ids of their own", async () => {
    await operate({ rowId: "s-1", type: "duplicate" }, fieldOf("sealedRows"));

    const [original, copy] = (await draft()).sealedRows as unknown as {
      story: { root: { children: { fields?: { id?: string; text?: string } }[] } };
    }[];
    expect(original?.story.root.children[1]?.fields?.id).toBe("node-of-the-row");
    expect(copy?.story.root.children[1]?.fields?.id).toMatch(/^[0-9a-f]{24}$/u);
    expect(copy?.story.root.children[1]?.fields?.text).toBe("Mind");
  });

  it("removes nothing when the row is too large for a token to put it back, since a removal from the page is always undone", async () => {
    await payload.update({
      collection: SITES as never,
      data: {
        layout: [{ blockType: "plain", id: "big", title: "x".repeat(RESTORE_TOKEN_LIMIT_BYTES) }],
      } as never,
      draft: true,
      id: siteId,
    });

    const { body, status } = await operate({ rowId: "big", type: "remove" });

    expect(status).toBe(422);
    expect(body.ok).not.toBe(true);
    expect(body).not.toHaveProperty("restoreToken");
    expect(idsOf((await draft()).layout)).toEqual(["big"]);
  });

  it("saves into the draft an autosave collection keeps, and says that it autosaves", async () => {
    const kept = await payload.create({
      collection: "autosaved" as never,
      data: { lines: [{ id: "auto-1", label: "One" }] } as never,
    });
    const lines = {
      collectionSlug: "autosaved",
      docId: String(kept.id),
      kind: "collection",
      locale: "en",
      path: "lines",
    };

    const { body } = await operate({ rowId: "auto-1", type: "duplicate" }, lines);

    expect(body).toMatchObject({ autosave: true, ok: true });
    const stored = (await payload.findByID({
      collection: "autosaved" as never,
      draft: true,
      id: kept.id,
    })) as unknown as { lines: Row[] };
    expect(stored.lines).toHaveLength(2);
    await payload.delete({ collection: "autosaved" as never, id: kept.id });
  });

  it("is refused as locked for a document another editor holds", async () => {
    const [other] = (
      await payload.find({ collection: "users", where: { email: { equals: READER.email } } })
    ).docs;
    const lock = await payload.create({
      collection: "payload-locked-documents" as never,
      data: {
        document: { relationTo: SITES, value: Number(siteId) || siteId },
        user: { relationTo: "users", value: other?.id },
      } as never,
    });

    const { body, status } = await operate({ by: 1, rowId: "a", type: "move" });
    await payload.delete({ collection: "payload-locked-documents" as never, id: lock.id });

    expect(status).toBe(423);
    expect(body).toMatchObject({ ok: false, reason: "locked" });
    expect(idsOf((await draft()).layout)).toEqual(["a", "b", "c"]);
  });
});
