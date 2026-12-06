import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CollectionConfig } from "payload";

import { bootTestPayload, type TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

const LINK = "translatorKitSource";

const rows: CollectionConfig = {
  slug: "rows",
  fields: [
    { name: "title", type: "text", localized: true },
    {
      name: "sections",
      type: "blocks",
      localized: true,
      blocks: [{ slug: "hero", fields: [{ name: "heading", type: "text", localized: true }] }],
    },
  ],
};

type Doc = { title?: string; sections?: (Record<string, unknown> & { id: string })[] };

let ctx: TestPayload;

describe("a translated row knows its original — with Payload's locale fallback on", () => {
  beforeAll(async () => {
    ctx = await bootTestPayload({ collections: [rows], fallback: true });
  });
  afterAll(async () => {
    await ctx?.cleanup();
  });

  it("a first translation writes every row with its link, and a second run changes nothing it should not", async () => {
    const created = await ctx.payload.create({
      collection: "rows" as "users",
      locale: "en",
      data: { title: "Doc", sections: [{ blockType: "hero", heading: "Alpha" }] } as never,
    });
    const id = String(created.id);
    const translate = async () => {
      const res = await callEndpoint(ctx.payload, "post", "/translator/enqueue", {
        body: {
          target_lng: "de",
          collection_slug: "rows",
          collection_id: [id],
          publish_on_translation: false,
        },
      });
      expect(res.status, JSON.stringify(res.data)).toBe(200);
    };
    const read = async (locale: string) => {
      return (await ctx.payload.findByID({
        collection: "rows" as "users",
        id,
        locale,
        fallbackLocale: false as never,
      })) as unknown as Doc;
    };

    await translate();

    const en = await read("en");
    const target = await read("de");
    expect(target.sections?.map((row) => row.heading)).toEqual(["de:Alpha"]);
    expect(target.sections?.map((row) => row[LINK])).toEqual(en.sections?.map((row) => row.id));

    await translate();

    expect((await read("de")).sections?.map((row) => row.heading)).toEqual(["de:Alpha"]);
  });
});
