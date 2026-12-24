import type { Block, CollectionConfig } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootTestPayload, type TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

const LINK = "translatorKitSource";

type Notice = { level: string; reason: string; message: string };
type Reply = { status: string; value?: unknown; notice?: Notice };
type Row = Record<string, unknown> & { id: string };
type Doc = { sections?: Row[]; box?: { cards?: Row[] } };

const hero: Block = { slug: "hero", fields: [{ name: "heading", type: "text", localized: true }] };
const cta: Block = { slug: "cta", fields: [{ name: "caption", type: "text", localized: true }] };

const own: CollectionConfig = {
  slug: "own",
  fields: [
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
  ],
};

let ctx: TestPayload;

const create = async (data: Doc): Promise<string> => {
  const created = await ctx.payload.create({
    collection: "own" as "users",
    locale: "en",
    data: data as never,
  });
  return String(created.id);
};

const read = async (id: string, locale: string): Promise<Doc> => {
  return (await ctx.payload.findByID({
    collection: "own" as "users",
    id,
    locale,
  })) as unknown as Doc;
};

const writeDe = async (id: string, data: Doc) => {
  await ctx.payload.update({ collection: "own" as "users", id, locale: "de", data: data as never });
};

const translateField = async (id: string, fieldPath: string): Promise<Reply> => {
  const res = await callEndpoint(ctx.payload, "post", "/translator/field", {
    body: { collection_slug: "own", field_path: fieldPath, target_lng: "de", doc_id: id },
  });
  expect(res.status, JSON.stringify(res.data)).toBe(200);
  return (res.data as { data: Reply }).data;
};

const withSections = async () => {
  const id = await create({
    sections: [
      { blockType: "hero", heading: "Alpha" },
      { blockType: "cta", caption: "Charlie" },
    ] as never,
  });
  const [alpha, charlie] = (await read(id, "en")).sections ?? [];
  return { id, alpha: alpha!, charlie: charlie! };
};

describe("per-field translation inside a list of the locale's own rows", () => {
  beforeAll(async () => {
    ctx = await bootTestPayload({ fieldSurface: true, collections: [own] });
  });
  afterAll(async () => {
    await ctx?.cleanup();
  });

  it("translates from the paired source row, where it stands in the source", async () => {
    const { id, alpha, charlie } = await withSections();
    await writeDe(id, {
      sections: [
        { blockType: "cta", caption: "C", [LINK]: charlie.id },
        { blockType: "hero", heading: "A", [LINK]: alpha.id },
      ] as never,
    });

    expect(await translateField(id, "sections.0.caption")).toEqual({
      status: "translated",
      value: "de:Charlie",
    });
    expect(await translateField(id, "sections.1.heading")).toEqual({
      status: "translated",
      value: "de:Alpha",
    });
  });

  it("follows the link in a list made per-locale by a localized group", async () => {
    const id = await create({ box: { cards: [{ label: "One" }, { label: "Two" }] } as never });
    const [one, two] = (await read(id, "en")).box?.cards ?? [];
    await writeDe(id, {
      box: {
        cards: [
          { label: "2", [LINK]: two!.id },
          { label: "1", [LINK]: one!.id },
        ],
      } as never,
    });

    expect(await translateField(id, "box.cards.0.label")).toEqual({
      status: "translated",
      value: "de:Two",
    });
  });

  describe("a row with no pair is refused, saying which", () => {
    const unpaired = (reply: Reply, message: string) => {
      expect(reply.status).toBe("noop");
      expect(reply.notice).toEqual({
        level: "warning",
        reason: "unpaired-row",
        message: expect.stringContaining(message),
      });
    };

    it("a row with no link", async () => {
      const { id } = await withSections();
      await writeDe(id, { sections: [{ blockType: "hero", heading: "By hand" }] as never });

      unpaired(await translateField(id, "sections.0.heading"), "not linked");
    });

    it("a row whose source row was deleted", async () => {
      const { id } = await withSections();
      await writeDe(id, {
        sections: [{ blockType: "hero", heading: "Orphan", [LINK]: "gone" }] as never,
      });

      unpaired(await translateField(id, "sections.0.heading"), "is gone");
    });

    it("a copy whose link another row already claims", async () => {
      const { id, alpha } = await withSections();
      await writeDe(id, {
        sections: [
          { blockType: "hero", heading: "A", [LINK]: alpha.id },
          { blockType: "hero", heading: "Copy", [LINK]: alpha.id },
        ] as never,
      });

      unpaired(await translateField(id, "sections.1.heading"), "already linked");
    });

    it("a row linked to a block of another type", async () => {
      const { id, charlie } = await withSections();
      await writeDe(id, {
        sections: [{ blockType: "hero", heading: "Mixed", [LINK]: charlie.id }] as never,
      });

      unpaired(await translateField(id, "sections.0.heading"), "another type");
    });

    it("a row past the saved rows", async () => {
      const { id, alpha } = await withSections();
      await writeDe(id, {
        sections: [{ blockType: "hero", heading: "A", [LINK]: alpha.id }] as never,
      });

      unpaired(await translateField(id, "sections.1.heading"), "isn't saved");
    });
  });
});
