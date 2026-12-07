import type {
  Block,
  CollectionConfig,
  CollectionSlug,
  Field,
  FieldHook,
  GlobalConfig,
  GlobalSlug,
  Payload,
  RequestContext,
} from "payload";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Rest } from "../support/restRequests";

import { VE_FIELD_EDIT_PATH } from "../../src/shared/protocol";
import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { postOfJson, restOf } from "../support/restRequests";
import { EDITOR, signIn } from "../support/unsavedRichTextRequests";

const NAME = "stored-siblings";
const MASK = "***";
const SEEDING = { seeding: true };

type Doc = Record<string, unknown>;
type Row = Doc & { id: string };

const masked: FieldHook = ({ context, value }) =>
  context.seeding || typeof value !== "string" ? value : MASK;

const scaled: FieldHook = ({ context, value }) =>
  context.seeding || typeof value !== "number" ? value : value * 100;

const slugOf =
  (name: string): FieldHook =>
  ({ siblingData, value }) =>
    typeof siblingData[name] === "string"
      ? siblingData[name].toLowerCase().replace(" ", "-")
      : value;

const maskedCode: Field = { hooks: { afterRead: [masked] }, name: "code", type: "text" };

const maskNotes = ({ context, doc }: { context: RequestContext; doc: Doc }): Doc => {
  if (context.seeding) return doc;
  const withNote = (holder: unknown) =>
    holder && typeof holder === "object" ? { ...holder, note: MASK } : holder;
  return {
    ...doc,
    info: withNote(doc.info),
    note: MASK,
    rows: Array.isArray(doc.rows) ? doc.rows.map(withNote) : doc.rows,
  };
};

const cardBlock: Block = {
  slug: "card",
  fields: [{ name: "heading", type: "text" }, maskedCode],
};

const fields: Field[] = [
  { name: "title", type: "text" },
  { hooks: { afterRead: [masked], beforeValidate: [slugOf("title")] }, name: "slug", type: "text" },
  { name: "note", type: "text" },
  { hooks: { afterRead: [masked] }, name: "secret", type: "text" },
  { hooks: { afterRead: [scaled] }, name: "price", type: "number" },
  { hooks: { afterRead: [masked] }, localized: true, name: "summary", type: "text" },
  { hidden: true, name: "hiddenCode", type: "text" },
  {
    access: { update: () => false },
    hooks: { afterRead: [masked] },
    name: "sealedCode",
    type: "text",
  },
  {
    name: "info",
    type: "group",
    fields: [
      { name: "heading", type: "text" },
      {
        hooks: { afterRead: [masked], beforeValidate: [slugOf("heading")] },
        name: "slug",
        type: "text",
      },
      { name: "note", type: "text" },
      { hooks: { afterRead: [masked] }, localized: true, name: "subtitle", type: "text" },
      maskedCode,
    ],
  },
  {
    name: "rows",
    type: "array",
    fields: [{ name: "label", type: "text" }, { name: "note", type: "text" }, maskedCode],
  },
  {
    localized: true,
    name: "localizedRows",
    type: "array",
    fields: [{ name: "label", type: "text" }, maskedCode],
  },
  { name: "layout", type: "blocks", blocks: [cardBlock] },
  {
    type: "tabs",
    tabs: [{ name: "extra", fields: [{ name: "heading", type: "text" }, maskedCode] }],
  },
];

const notes: CollectionConfig = {
  slug: "notes",
  fields,
  hooks: { afterRead: [maskNotes] },
  versions: { drafts: true },
};

const autosavedNotes: CollectionConfig = {
  ...notes,
  slug: "autosavedNotes",
  versions: { drafts: { autosave: true } },
};

const noteSettings: GlobalConfig = {
  slug: "noteSettings",
  fields,
  hooks: { afterRead: [maskNotes] },
  versions: { drafts: true },
};

const english: Doc = {
  hiddenCode: "hidden-1",
  info: {
    code: "info-code",
    heading: "Info",
    note: "info-note",
    slug: "info",
    subtitle: "Info EN",
  },
  layout: [{ blockType: "card", code: "card-code", heading: "Card" }],
  localizedRows: [{ code: "en-row-code", label: "EN row" }],
  note: "top-note",
  price: 12,
  rows: [
    { code: "row-1-code", label: "Row 1", note: "row-1-note" },
    { code: "row-2-code", label: "Row 2", note: "row-2-note" },
  ],
  sealedCode: "sealed-1",
  secret: "s3cret",
  slug: "title",
  summary: "Summary EN",
  title: "Title",
  extra: { code: "extra-code", heading: "Extra" },
};

const german: Doc = {
  info: { subtitle: "Info DE" },
  localizedRows: [{ code: "de-row-code", label: "DE row" }],
  summary: "Summary DE",
};

const TIMES = new Set(["createdAt", "updatedAt"]);

const withoutTimes = (doc: Doc): Doc =>
  Object.fromEntries(Object.entries(doc).filter(([key]) => !TIMES.has(key)));

const rowsOf = (doc: Doc, name: string): Row[] => doc[name] as Row[];

type Target = {
  kind: "collection" | "global";
  slug: string;
  seed(payload: Payload): Promise<string | undefined>;
  stored(payload: Payload, docId: string | undefined): Promise<Doc>;
};

const collectionTarget = (slug: string): Target => ({
  kind: "collection",
  async seed(payload) {
    const collection = slug as CollectionSlug;
    const created = await payload.create({
      collection,
      context: SEEDING,
      data: english,
      draft: true,
      locale: "en",
      showHiddenFields: true,
    });
    await payload.update({
      collection,
      context: SEEDING,
      data: german,
      draft: true,
      id: created.id,
      locale: "de",
      showHiddenFields: true,
    });
    return String(created.id);
  },
  async stored(payload, docId) {
    const { docs } = await payload.db.findVersions({
      collection: slug as CollectionSlug,
      limit: 1,
      locale: "all",
      pagination: false,
      sort: "-updatedAt",
      where: { and: [{ parent: { equals: Number(docId) } }, { latest: { equals: true } }] },
    });
    return withoutTimes(docs[0]!.version as Doc);
  },
  slug,
});

const globalTarget = (slug: string): Target => ({
  kind: "global",
  async seed(payload) {
    const global = slug as GlobalSlug;
    const seed = { context: SEEDING, draft: true, showHiddenFields: true, slug: global } as const;
    await payload.updateGlobal({ ...seed, data: english, locale: "en" });
    await payload.updateGlobal({ ...seed, data: german, locale: "de" });
    return undefined;
  },
  async stored(payload) {
    const { docs } = await payload.db.findGlobalVersions({
      global: slug,
      limit: 1,
      locale: "all",
      pagination: false,
      sort: "-updatedAt",
      where: { latest: { equals: true } },
    });
    return withoutTimes(docs[0]!.version as Doc);
  },
  slug,
});

const TARGETS = [
  collectionTarget(notes.slug),
  collectionTarget(autosavedNotes.slug),
  globalTarget(noteSettings.slug),
];

describe("a field edit through the endpoint, with afterRead hooks that change other values", () => {
  let payload: Payload;
  let rest: Rest;
  let editor: Headers;

  beforeAll(async () => {
    payload = await startRealPayload({
      collections: [notes, autosavedNotes],
      globals: [noteSettings],
      name: NAME,
      plugin: { inlineEditing: true, instantPreview: true },
    });
    rest = restOf(payload, NAME);
    editor = await signIn(payload, EDITOR);
  }, START_TIMEOUT_MS);

  afterAll(() => payload.destroy());

  describe.each(TARGETS)("of $kind $slug", (target) => {
    let docId: string | undefined;

    const edit = async (key: string, value: string) => {
      const answer = await rest(
        VE_FIELD_EDIT_PATH,
        postOfJson(
          { collectionSlug: target.slug, docId, key, kind: target.kind, locale: "en", value },
          editor
        )
      );
      return { body: (await answer.json()) as Doc, status: answer.status };
    };

    const editedAt = async (
      key: (stored: Doc) => string,
      value: string,
      place: (stored: Doc) => void
    ) => {
      docId = await target.seed(payload);
      const before = await target.stored(payload, docId);
      const answer = await edit(key(before), value);
      const after = await target.stored(payload, docId);
      place(before);
      return { after, answer, expected: before };
    };

    it("keeps every stored value but a top-level text it changes and what a hook of the project sets", async () => {
      const { after, answer, expected } = await editedAt(
        () => "title",
        "New title",
        (stored) => {
          stored.title = "New title";
          stored.slug = "new-title";
        }
      );

      expect(answer).toEqual({ body: expect.objectContaining({ saved: true }), status: 200 });
      expect(after).toEqual(expected);
    });

    it("keeps the other values of a group and what a hook of the project sets in it", async () => {
      const { after, answer, expected } = await editedAt(
        () => "info.heading",
        "New info",
        (stored) => {
          Object.assign(stored.info as Doc, { heading: "New info", slug: "new-info" });
        }
      );

      expect(answer.status).toBe(200);
      expect(after).toEqual(expected);
    });

    it("keeps the other values of the row and the other rows of an array", async () => {
      const { after, answer, expected } = await editedAt(
        (stored) => `rows.${rowsOf(stored, "rows")[1]!.id}.label`,
        "New row",
        (stored) => {
          rowsOf(stored, "rows")[1]!.label = "New row";
        }
      );

      expect(answer.status).toBe(200);
      expect(after).toEqual(expected);
    });

    it("keeps the other values of a block", async () => {
      const { after, answer, expected } = await editedAt(
        (stored) => `layout.${rowsOf(stored, "layout")[0]!.id}.heading`,
        "New card",
        (stored) => {
          rowsOf(stored, "layout")[0]!.heading = "New card";
        }
      );

      expect(answer.status).toBe(200);
      expect(after).toEqual(expected);
    });

    it("keeps the other values of a named tab", async () => {
      const { after, answer, expected } = await editedAt(
        () => "extra.heading",
        "New extra",
        (stored) => {
          (stored.extra as Doc).heading = "New extra";
        }
      );

      expect(answer.status).toBe(200);
      expect(after).toEqual(expected);
    });

    it("keeps the other locale and the other values of a row of a localized array", async () => {
      const rowsInEnglish = (stored: Doc) => (stored.localizedRows as Record<string, Row[]>).en!;
      const { after, answer, expected } = await editedAt(
        (stored) => `localizedRows.${rowsInEnglish(stored)[0]!.id}.label`,
        "New EN row",
        (stored) => {
          rowsInEnglish(stored)[0]!.label = "New EN row";
        }
      );

      expect(answer.status).toBe(200);
      expect(after).toEqual(expected);
    });
  });
});
