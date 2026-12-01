import type {
  Access,
  Block,
  CollectionConfig,
  GlobalConfig,
  Payload,
  PayloadRequest,
} from "payload";

import { createLocalReq } from "payload";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { VeRowOperation } from "../../src/shared/protocol";

import { VE_ROW_OPERATION_PATH, VE_ROW_OPTIONS_PATH } from "../../src/shared/protocol";
import { withoutMarker } from "../../src/shared/stegaText";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, READER, signIn } from "../support/unsavedRichTextRequests";

type Row = Record<string, unknown> & { id: string };

type Answer = { status: number; body: Record<string, unknown> };

const SITES = "sites";

const everyoneButTheReader: Access = ({ req }) => req.user?.email !== READER.email;

const HIDDEN = { name: "_hidden", type: "checkbox" } as const;

const noteBlock: Block = {
  slug: "note",
  fields: [
    { defaultValue: "Default text", name: "text", type: "text" },
    HIDDEN,
    { name: "items", type: "array", fields: [{ name: "label", type: "text" }, HIDDEN] },
  ],
};

const plainBlock: Block = { slug: "plain", fields: [{ name: "title", type: "text" }] };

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
  ],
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

describe("row operations on a document without an open form", () => {
  let payload: Payload;
  let editor: Headers;
  let reader: Headers;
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
    req.text = async () => JSON.stringify(body);
    const response = (await endpoint!.handler(req)) as Response;
    return { body: (await response.json()) as Record<string, unknown>, status: response.status };
  };

  const fieldOf = (path: string, extra: object = {}) => ({
    collectionSlug: SITES,
    docId: siteId,
    kind: "collection",
    locale: "en",
    path,
    ...extra,
  });

  const operate = (
    operation: VeRowOperation,
    field: object = fieldOf("layout"),
    headers: Headers | null = editor,
    extra: object = {}
  ) => post(VE_ROW_OPERATION_PATH, { ...field, ...extra, operation }, headers);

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

  const idsOf = (rows: readonly Row[] | undefined) => (rows ?? []).map(({ id }) => id);

  beforeAll(async () => {
    payload = await startRealPayload({
      collections: [sites, memos],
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
          { label: "Note", slug: "note" },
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
});
