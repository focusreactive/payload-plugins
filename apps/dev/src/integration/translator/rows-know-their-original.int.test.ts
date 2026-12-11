import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Block, CollectionConfig } from "payload";

import { bootTestPayload, type TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

const LINK = "translatorKitSource";

const hero: Block = {
  slug: "hero",
  fields: [
    { name: "heading", type: "text", localized: true },
    { name: "anchor", type: "text" },
  ],
};
const cta: Block = { slug: "cta", fields: [{ name: "caption", type: "text", localized: true }] };

const rows: CollectionConfig = {
  slug: "rows",
  fields: [
    { name: "title", type: "text", localized: true },
    { name: "sections", type: "blocks", localized: true, blocks: [hero, cta] },
    {
      name: "box",
      type: "group",
      localized: true,
      fields: [
        {
          name: "cards",
          type: "array",
          fields: [{ name: "label", type: "text", localized: true }],
        },
      ],
    },
    {
      type: "tabs",
      tabs: [
        {
          name: "extra",
          localized: true,
          fields: [
            {
              name: "notes",
              type: "array",
              fields: [{ name: "text", type: "text", localized: true }],
            },
          ],
        },
      ],
    },
    {
      name: "items",
      type: "array",
      localized: true,
      fields: [
        { name: "label", type: "text", localized: true },
        { name: "subs", type: "array", fields: [{ name: "text", type: "text", localized: true }] },
      ],
    },
  ],
};

const drafted: CollectionConfig = {
  slug: "drafted",
  versions: { drafts: true },
  fields: [{ name: "sections", type: "blocks", localized: true, blocks: [hero, cta] }],
};

type Row = Record<string, unknown> & { id: string };
type Doc = {
  title?: string;
  sections?: Row[];
  box?: { cards?: Row[] };
  extra?: { notes?: Row[] };
  items?: (Row & { subs?: Row[] })[];
};

const de = (text: string) => {
  return `de:${text}`;
};

let ctx: TestPayload;

const create = async (data: Doc): Promise<string> => {
  const created = await ctx.payload.create({
    collection: "rows" as "users",
    locale: "en",
    data: data as never,
  });
  return String(created.id);
};

const read = async (id: string, locale: string): Promise<Doc> => {
  return (await ctx.payload.findByID({
    collection: "rows" as "users",
    id,
    locale,
  })) as unknown as Doc;
};

const write = async (id: string, locale: string, data: Doc) => {
  await ctx.payload.update({
    collection: "rows" as "users",
    id,
    locale,
    data: data as never,
  });
};

type RunOptions = {
  filters?: unknown[];
  rebuild?: boolean;
  unlinked_lists?: "skip" | "append" | "rebuild";
  unlinked_list_answers?: Record<string, "append" | "replace">;
};

const translate = async (id: string, options: RunOptions = {}) => {
  const res = await callEndpoint(ctx.payload, "post", "/translator/enqueue", {
    body: {
      target_lng: "de",
      collection_slug: "rows",
      collection_id: [id],
      publish_on_translation: false,
      ...options,
    },
  });
  expect(res.status, JSON.stringify(res.data)).toBe(200);
};

const STALE = [{ kind: "rule", name: "stale" }];
const only = (...addresses: string[]) => {
  return [{ kind: "leaves", addresses }];
};

type UnlinkedList = { address: string; sourceRows: number; targetRows: number };
type RowsState = { unlinkedLists: UnlinkedList[]; missingRows: string[] } | undefined;

const rowsState = async (id: string, locale: string): Promise<RowsState> => {
  const res = await callEndpoint(
    ctx.payload,
    "get",
    "/translator/document-state/:collection_slug/:collection_id",
    { routeParams: { collection_slug: "rows", collection_id: id } }
  );
  expect(res.status, JSON.stringify(res.data)).toBe(200);
  const state = (res.data as { data: { locales: { locale: string; rows?: RowsState }[] } }).data;
  return state.locales.find((entry) => entry.locale === locale)?.rows;
};

const headings = (doc: Doc) => {
  return (doc.sections ?? []).map((row) => (row.heading ?? row.caption) as string);
};

describe("a translated row knows its original", () => {
  beforeAll(async () => {
    ctx = await bootTestPayload({ collections: [rows, drafted] });
  });
  afterAll(async () => {
    await ctx?.cleanup();
  });

  it("first translation writes the source row's id on every per-locale row it creates", async () => {
    const id = await create({
      title: "Doc",
      sections: [
        { blockType: "hero", heading: "Alpha" },
        { blockType: "cta", caption: "Charlie" },
      ] as never,
      box: { cards: [{ label: "Card" }] as never },
      extra: { notes: [{ text: "Note" }] as never },
      items: [{ label: "Item", subs: [{ text: "Sub" }] }] as never,
    });

    await translate(id);

    const en = await read(id, "en");
    const target = await read(id, "de");
    expect(headings(target)).toEqual([de("Alpha"), de("Charlie")]);
    expect(target.sections?.map((row) => row[LINK])).toEqual(en.sections?.map((row) => row.id));
    expect(target.sections?.map((row) => row.id)).not.toEqual(en.sections?.map((row) => row.id));
    expect(target.box?.cards?.[0]?.[LINK]).toBe(en.box?.cards?.[0]?.id);
    expect(target.extra?.notes?.[0]?.[LINK]).toBe(en.extra?.notes?.[0]?.id);
    expect(target.items?.[0]?.[LINK]).toBe(en.items?.[0]?.id);
    expect(target.items?.[0]?.subs?.[0]?.[LINK]).toBe(en.items?.[0]?.subs?.[0]?.id);
    expect(target.items?.[0]?.subs?.[0]?.text).toBe(de("Sub"));
    expect(headings(await read(id, "en")), "the source is never written").toEqual([
      "Alpha",
      "Charlie",
    ]);
  });

  it("a hand edit, a target-only row, the target's order and its ids all survive a run", async () => {
    const id = await create({
      title: "Doc",
      sections: [
        { blockType: "hero", heading: "Alpha" },
        { blockType: "cta", caption: "Charlie" },
      ] as never,
    });
    await translate(id);
    const before = await read(id, "de");
    const [alpha, charlie] = before.sections ?? [];

    await write(id, "de", {
      sections: [
        { id: charlie!.id, blockType: "cta", caption: de("Charlie") },
        { blockType: "cta", caption: "DE only" },
        { id: alpha!.id, blockType: "hero", heading: "MANUAL" },
      ] as never,
    });
    const edited = await read(id, "de");
    await write(id, "en", { title: "Doc, edited" });

    await translate(id, { filters: STALE });

    const after = await read(id, "de");
    expect(after.title).toBe(de("Doc, edited"));
    expect(headings(after)).toEqual([de("Charlie"), "DE only", "MANUAL"]);
    expect(after.sections?.map((row) => row.id)).toEqual(edited.sections?.map((row) => row.id));
  });

  it("a source row with no pair, touched by the run, is inserted after its neighbour's pair", async () => {
    const id = await create({
      sections: [
        { blockType: "hero", heading: "Alpha" },
        { blockType: "cta", caption: "Charlie" },
      ] as never,
    });
    await translate(id);
    const en = await read(id, "en");
    await write(id, "en", {
      sections: [
        en.sections![0],
        { blockType: "hero", heading: "Bravo" },
        en.sections![1],
      ] as never,
    });

    const enBravo = (await read(id, "en")).sections![1]!;
    expect(
      (await rowsState(id, "de"))?.missingRows,
      "the state names the row before the run"
    ).toEqual([`sections.${enBravo.id}:hero`]);

    await translate(id, { filters: STALE });

    const after = await read(id, "de");
    const enAfter = await read(id, "en");
    expect(headings(after)).toEqual([de("Alpha"), de("Bravo"), de("Charlie")]);
    expect(await rowsState(id, "de"), "and nothing once it is added").toEqual({
      unlinkedLists: [],
      missingRows: [],
    });
    expect(after.sections?.[1]?.[LINK]).toBe(enAfter.sections?.[1]?.id);
  });

  it("a source row with no pair is not inserted when the run does not touch it", async () => {
    const id = await create({
      title: "Doc",
      sections: [{ blockType: "hero", heading: "Alpha" }] as never,
    });
    await translate(id);
    const en = await read(id, "en");
    await write(id, "en", {
      title: "Doc, edited",
      sections: [en.sections![0], { blockType: "hero", heading: "Bravo" }] as never,
    });

    await translate(id, { filters: only("title") });

    expect(headings(await read(id, "de"))).toEqual([de("Alpha")]);
  });

  it("the stale rule never writes source text into the target", async () => {
    const id = await create({
      sections: [
        { blockType: "hero", heading: "Alpha" },
        { blockType: "hero", heading: "Bravo" },
        { blockType: "cta", caption: "Charlie" },
      ] as never,
    });
    await translate(id);
    const en = await read(id, "en");
    await write(id, "en", {
      sections: en.sections!.map((row) =>
        row.heading === "Bravo" ? { ...row, heading: "Bravo-3" } : row
      ) as never,
    });

    await translate(id, { filters: STALE });

    expect(headings(await read(id, "de"))).toEqual([de("Alpha"), de("Bravo-3"), de("Charlie")]);
  });

  it("one field picked inside a linked per-locale row is the only one written", async () => {
    const id = await create({ items: [{ label: "Label", subs: [{ text: "Sub" }] }] as never });
    await translate(id);
    const first = await read(id, "de");
    const [item] = first.items ?? [];
    await write(id, "de", {
      items: [
        { ...item!, label: "MANUAL label", subs: [{ ...item!.subs![0]!, text: "MANUAL sub" }] },
      ] as never,
    });
    const en = await read(id, "en");
    const [enItem] = en.items ?? [];
    await write(id, "en", {
      items: [
        { ...enItem!, label: "Label 2", subs: [{ ...enItem!.subs![0]!, text: "Sub 2" }] },
      ] as never,
    });

    await translate(id, { filters: only(`items.${enItem!.id}.label`) });

    const after = await read(id, "de");
    expect(after.items?.[0]?.label).toBe(de("Label 2"));
    expect(after.items?.[0]?.subs?.[0]?.text, "the field left out keeps the locale's text").toBe(
      "MANUAL sub"
    );
    expect(after.items?.[0]?.id).toBe(item!.id);
    expect(after.items?.[0]?.subs?.[0]?.id).toBe(item!.subs![0]!.id);
  });

  it("a copied row carrying a claimed link is left alone", async () => {
    const id = await create({ sections: [{ blockType: "hero", heading: "Alpha" }] as never });
    await translate(id);
    const target = await read(id, "de");
    const original = target.sections![0]!;
    await write(id, "de", {
      sections: [original, { blockType: "hero", heading: "COPY", [LINK]: original[LINK] }] as never,
    });
    const en = await read(id, "en");
    await write(id, "en", {
      sections: [{ ...en.sections![0], heading: "Alpha-2" }] as never,
    });

    await translate(id);

    expect(headings(await read(id, "de"))).toEqual([de("Alpha-2"), "COPY"]);
  });

  it("a row whose source row was deleted is left alone", async () => {
    const id = await create({
      sections: [
        { blockType: "hero", heading: "Alpha" },
        { blockType: "cta", caption: "Charlie" },
      ] as never,
    });
    await translate(id);
    const en = await read(id, "en");
    await write(id, "en", { sections: [en.sections![0]] as never });

    await translate(id);

    expect(headings(await read(id, "de"))).toEqual([de("Alpha"), de("Charlie")]);
  });

  it("a duplicated document's rows carry no link and are left alone by a default run", async () => {
    const id = await create({ sections: [{ blockType: "hero", heading: "Alpha" }] as never });
    await translate(id);
    await write(id, "de", {
      sections: [
        ...(await read(id, "de")).sections!,
        { blockType: "cta", caption: "DE only" },
      ] as never,
    });

    const copy = await ctx.payload.duplicate({ collection: "rows" as "users", id });
    const copyId = String(copy.id);
    const copied = await read(copyId, "de");
    expect(copied.sections?.map((row) => row[LINK] ?? null)).toEqual([null, null]);

    await translate(copyId);

    expect(headings(await read(copyId, "de"))).toEqual([de("Alpha"), "DE only"]);
  });

  it("nested: under a localized group, a localized tab and a localized array, edits survive and new rows are inserted whole", async () => {
    const id = await create({
      title: "Doc",
      box: { cards: [{ label: "Card" }] as never },
      extra: { notes: [{ text: "Note" }] as never },
      items: [{ label: "Item", subs: [{ text: "Sub" }] }] as never,
    });
    await translate(id);
    const target = await read(id, "de");
    await write(id, "de", {
      box: { cards: [{ ...target.box!.cards![0], label: "MANUAL card" }] as never },
      extra: {
        notes: [...target.extra!.notes!, { text: "DE only note" }] as never,
      },
      items: [
        {
          ...target.items![0],
          subs: [{ ...target.items![0]!.subs![0], text: "MANUAL sub" }, { text: "DE only sub" }],
        },
      ] as never,
    });
    const en = await read(id, "en");
    await write(id, "en", {
      title: "Doc, edited",
      items: [
        { ...en.items![0], subs: [...en.items![0]!.subs!, { text: "Sub 2" }] },
        { label: "Item 2", subs: [{ text: "Sub 3" }] },
      ] as never,
    });

    await translate(id, { filters: STALE });

    const after = await read(id, "de");
    expect(after.box?.cards?.map((row) => row.label)).toEqual(["MANUAL card"]);
    expect(after.extra?.notes?.map((row) => row.text)).toEqual([de("Note"), "DE only note"]);
    expect(after.items?.map((row) => row.label)).toEqual([de("Item"), de("Item 2")]);
    expect(after.items?.[0]?.subs?.map((row) => row.text)).toEqual([
      "MANUAL sub",
      de("Sub 2"),
      "DE only sub",
    ]);
    expect(after.items?.[1]?.subs?.map((row) => row.text)).toEqual([de("Sub 3")]);
  });

  describe("a list with rows and no links", () => {
    const seedUnlinked = async () => {
      const id = await create({
        sections: [
          { blockType: "hero", heading: "Alpha" },
          { blockType: "cta", caption: "Charlie" },
        ] as never,
      });
      await write(id, "de", {
        sections: [{ blockType: "hero", heading: "Eigener Held" }] as never,
      });
      return id;
    };

    it("makes the document state report the locale as needing a decision", async () => {
      const id = await seedUnlinked();

      expect((await rowsState(id, "de"))?.unlinkedLists).toEqual([
        { address: "sections", sourceRows: 2, targetRows: 1 },
      ]);
    });

    it("is not changed by a default run", async () => {
      const id = await seedUnlinked();

      await translate(id);

      expect(headings(await read(id, "de"))).toEqual(["Eigener Held"]);
    });

    it("gets the source rows beside its own when the run says append", async () => {
      const id = await seedUnlinked();

      await translate(id, { unlinked_lists: "append" });

      const target = await read(id, "de");
      expect(headings(target)).toEqual(["Eigener Held", de("Alpha"), de("Charlie")]);
      expect(target.sections?.[0]?.[LINK] ?? null).toBeNull();
    });

    it("is rebuilt from the source when the run says rebuild", async () => {
      const id = await seedUnlinked();

      await translate(id, { unlinked_lists: "rebuild" });

      const en = await read(id, "en");
      const target = await read(id, "de");
      expect(headings(target)).toEqual([de("Alpha"), de("Charlie")]);
      expect(target.sections?.map((row) => row[LINK])).toEqual(en.sections?.map((row) => row.id));
    });
  });

  it("a list's own answer replaces that list only: a second list and the plain fields stay", async () => {
    const id = await create({
      title: "Home",
      sections: [
        { blockType: "hero", heading: "Alpha" },
        { blockType: "cta", caption: "Charlie" },
      ] as never,
      items: [{ label: "One" }] as never,
    });
    await write(id, "de", {
      title: "Startseite",
      sections: [{ blockType: "hero", heading: "Eigener Held" }] as never,
      items: [{ label: "Eigenes" }] as never,
    });
    const en = await read(id, "en");

    await translate(id, {
      filters: only(`sections.${en.sections?.[0]?.id}:hero.heading`),
      unlinked_list_answers: { sections: "replace" },
    });

    const target = await read(id, "de");
    expect(target.title).toBe("Startseite");
    expect(headings(target)).toEqual([de("Alpha"), de("Charlie")]);
    expect(target.sections?.map((row) => row[LINK])).toEqual(en.sections?.map((row) => row.id));
    expect(target.items?.map((row) => row.label)).toEqual(["Eigenes"]);
  });

  it("rebuild makes the target a translated mirror of the source and keeps paired ids", async () => {
    const id = await create({
      title: "Doc",
      sections: [
        { blockType: "hero", heading: "Alpha" },
        { blockType: "cta", caption: "Charlie" },
      ] as never,
    });
    await translate(id);
    const [alpha, charlie] = (await read(id, "de")).sections ?? [];
    await write(id, "de", {
      title: "Eigener Titel",
      sections: [
        { id: charlie!.id, blockType: "cta", caption: "MANUAL" },
        { blockType: "cta", caption: "DE only" },
        { id: alpha!.id, blockType: "hero", heading: de("Alpha") },
      ] as never,
    });

    await translate(id, { rebuild: true });

    const en = await read(id, "en");
    const after = await read(id, "de");
    expect(after.title).toBe(de("Doc"));
    expect(headings(after)).toEqual([de("Alpha"), de("Charlie")]);
    expect(after.sections?.map((row) => row.id)).toEqual([alpha!.id, charlie!.id]);
    expect(after.sections?.map((row) => row[LINK])).toEqual(en.sections?.map((row) => row.id));
  });

  it("a translation saved as a draft keeps its links, so the next run pairs the draft's rows", async () => {
    const draftOf = async (id: string, locale: string): Promise<Doc> => {
      return (await ctx.payload.findByID({
        collection: "drafted" as "users",
        id,
        locale,
        draft: true,
      })) as unknown as Doc;
    };
    const saveDraft = async (id: string, locale: string, data: Doc) => {
      await ctx.payload.update({
        collection: "drafted" as "users",
        id,
        locale,
        draft: true,
        data: data as never,
      });
    };
    const created = await ctx.payload.create({
      collection: "drafted" as "users",
      locale: "en",
      data: { _status: "published", sections: [{ blockType: "hero", heading: "Alpha" }] } as never,
    });
    const id = String(created.id);
    const run = (filters?: unknown[]) => {
      return callEndpoint(ctx.payload, "post", "/translator/enqueue", {
        body: {
          target_lng: "de",
          collection_slug: "drafted",
          collection_id: [id],
          publish_on_translation: false,
          ...(filters && { filters }),
        },
      }).then((res) => expect(res.status, JSON.stringify(res.data)).toBe(200));
    };

    await run();
    const [alpha] = (await draftOf(id, "de")).sections ?? [];
    await saveDraft(id, "de", {
      sections: [{ id: alpha!.id, blockType: "hero", heading: "MANUAL" }] as never,
    });
    const en = await draftOf(id, "en");
    await ctx.payload.update({
      collection: "drafted" as "users",
      id,
      locale: "en",
      data: {
        _status: "published",
        sections: [...(en.sections ?? []), { blockType: "cta", caption: "Charlie" }],
      } as never,
    });

    await run(STALE);

    const source = await draftOf(id, "en");
    const after = await draftOf(id, "de");
    expect(headings(after)).toEqual(["MANUAL", de("Charlie")]);
    expect(after.sections?.[0]?.id).toBe(alpha!.id);
    expect(after.sections?.map((row) => row[LINK])).toEqual(source.sections?.map((row) => row.id));
  });
});
