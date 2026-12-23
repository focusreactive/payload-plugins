import type { Field, Payload } from "payload";

import { describe, expect, it, vi } from "vitest";

import { templateRowsFor } from "../../src/pageTemplates/templateRows";

const FIELDS = [
  {
    name: "layout",
    type: "blocks",
    blocks: [
      {
        slug: "hero",
        fields: [
          {
            name: "items",
            type: "blocks",
            blocks: [{ slug: "card", fields: [{ name: "title", type: "text" }] }],
          },
        ],
      },
    ],
  },
] as unknown as Field[];

const CAPTURED = [{ path: "layout", localizedAt: null, blockSlugs: ["hero"] }];

const rowsOf = async (template: unknown, asked = "5") => {
  const findByID = vi.fn(async () => template);
  const payload = {
    collections: { "page-templates": {} },
    config: { blocks: [] },
    db: { defaultIDType: "number" },
    findByID,
  } as unknown as Payload;
  const outcome = await templateRowsFor({
    payload,
    user: null,
    templatesSlug: "page-templates",
    asked,
    collection: { slug: "pages", fields: FIELDS },
    captured: CAPTURED,
    locale: "es",
    defaultLocale: "en",
    data: {},
  });
  return { outcome, findByID };
};

describe("templateRowsFor", () => {
  it("returns the rows without ids, with unknown nested blocks left out and the skipped count", async () => {
    const { outcome, findByID } = await rowsOf({
      name: "Landing",
      collection: "pages",
      content: {
        layout: [
          {
            id: "row",
            blockType: "hero",
            items: [
              { id: "card", blockType: "card", title: "Kept" },
              { blockType: "gone", title: "Dropped" },
            ],
          },
          { blockType: "removed" },
        ],
      },
    });

    expect(outcome).toEqual({
      found: true,
      name: "Landing",
      rows: { layout: [{ blockType: "hero", items: [{ blockType: "card", title: "Kept" }] }] },
      skipped: 1,
    });
    expect(findByID).toHaveBeenCalledWith(
      expect.objectContaining({ id: 5, locale: "es", overrideAccess: false })
    );
  });

  it("reports a template of another collection", async () => {
    const { outcome } = await rowsOf({ collection: "posts", content: {} });
    expect(outcome).toMatchObject({ found: false, problem: "wrongCollection" });
  });

  it("reports a missing template as not loaded", async () => {
    const { outcome } = await rowsOf(null);
    expect(outcome).toMatchObject({ found: false, problem: "loadFailed" });
  });

  it("never reads a template by a malformed id", async () => {
    const { outcome, findByID } = await rowsOf({ collection: "pages", content: {} }, "5 or 1=1");
    expect(outcome).toMatchObject({ found: false, problem: "loadFailed" });
    expect(findByID).not.toHaveBeenCalled();
  });
});
