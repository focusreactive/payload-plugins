import type { Field } from "payload";

import { describe, expect, it } from "vitest";

import { capturedFieldsOf } from "../../src/pageTemplates/capturedFields";

const heroBlock = { slug: "hero", fields: [] };
const quoteBlock = { slug: "quote", fields: [] };

describe("capturedFieldsOf", () => {
  it("captures top-level blocks fields and those inside unnamed tabs, rows and collapsibles", () => {
    const fields: Field[] = [
      { name: "title", type: "text" },
      { name: "hero", type: "blocks", blocks: [heroBlock] },
      {
        type: "tabs",
        tabs: [
          {
            label: "Content",
            fields: [
              {
                type: "row",
                fields: [{ name: "layout", type: "blocks", blocks: [heroBlock, quoteBlock] }],
              },
            ],
          },
        ],
      },
      {
        type: "collapsible",
        label: "More",
        fields: [{ name: "footer", type: "blocks", blocks: [quoteBlock] }],
      },
    ];

    expect(capturedFieldsOf(fields, true)).toEqual([
      { path: "hero", localizedAt: null, blockSlugs: ["hero"] },
      { path: "layout", localizedAt: null, blockSlugs: ["hero", "quote"] },
      { path: "footer", localizedAt: null, blockSlugs: ["quote"] },
    ]);
  });

  it("adds the name of a named group to the path", () => {
    const fields: Field[] = [
      {
        name: "content",
        type: "group",
        fields: [{ name: "layout", type: "blocks", blocks: [heroBlock] }],
      },
    ];

    expect(capturedFieldsOf(fields, true)).toEqual([
      { path: "content.layout", localizedAt: null, blockSlugs: ["hero"] },
    ]);
  });

  it("adds no segment for a group without a name", () => {
    const fields = [
      {
        type: "group",
        label: "Presentational",
        fields: [{ name: "layout", type: "blocks", blocks: [heroBlock] }],
      },
    ] as Field[];

    expect(capturedFieldsOf(fields, true)).toEqual([
      { path: "layout", localizedAt: null, blockSlugs: ["hero"] },
    ]);
  });

  it("adds the name of a named tab to the path", () => {
    const fields: Field[] = [
      {
        type: "tabs",
        tabs: [{ name: "page", fields: [{ name: "layout", type: "blocks", blocks: [heroBlock] }] }],
      },
    ];

    expect(capturedFieldsOf(fields, true)).toEqual([
      { path: "page.layout", localizedAt: null, blockSlugs: ["hero"] },
    ]);
  });

  it("marks a localized blocks field at its own segment", () => {
    const fields: Field[] = [
      {
        name: "content",
        type: "group",
        fields: [{ name: "layout", type: "blocks", localized: true, blocks: [heroBlock] }],
      },
    ];

    expect(capturedFieldsOf(fields, true)).toEqual([
      { path: "content.layout", localizedAt: 1, blockSlugs: ["hero"] },
    ]);
  });

  it("marks a localized named group holding a blocks field at the group segment", () => {
    const fields: Field[] = [
      {
        name: "group",
        type: "group",
        localized: true,
        fields: [{ name: "layout", type: "blocks", blocks: [heroBlock] }],
      },
    ];

    expect(capturedFieldsOf(fields, true)).toEqual([
      { path: "group.layout", localizedAt: 0, blockSlugs: ["hero"] },
    ]);
  });

  it("keeps the first localized segment when localized fields are nested", () => {
    const fields: Field[] = [
      {
        type: "tabs",
        tabs: [
          {
            name: "page",
            localized: true,
            fields: [{ name: "layout", type: "blocks", localized: true, blocks: [heroBlock] }],
          },
        ],
      },
    ];

    expect(capturedFieldsOf(fields, true)).toEqual([
      { path: "page.layout", localizedAt: 0, blockSlugs: ["hero"] },
    ]);
  });

  it("skips blocks fields inside arrays and blocks", () => {
    const fields: Field[] = [
      {
        name: "items",
        type: "array",
        fields: [{ name: "inner", type: "blocks", blocks: [heroBlock] }],
      },
      {
        name: "layout",
        type: "blocks",
        blocks: [
          { slug: "section", fields: [{ name: "nested", type: "blocks", blocks: [quoteBlock] }] },
        ],
      },
    ];

    expect(capturedFieldsOf(fields, true)).toEqual([
      { path: "layout", localizedAt: null, blockSlugs: ["section"] },
    ]);
  });

  it("reads the block slugs of block references", () => {
    const fields: Field[] = [
      { name: "layout", type: "blocks", blocks: [], blockReferences: ["hero", quoteBlock] },
    ];

    expect(capturedFieldsOf(fields, true)).toEqual([
      { path: "layout", localizedAt: null, blockSlugs: ["hero", "quote"] },
    ]);
  });

  it("never marks a field localized when the project has no localization", () => {
    const fields: Field[] = [
      { name: "layout", type: "blocks", localized: true, blocks: [heroBlock] },
      {
        name: "group",
        type: "group",
        localized: true,
        fields: [{ name: "layout", type: "blocks", blocks: [heroBlock] }],
      },
    ];

    expect(capturedFieldsOf(fields, false)).toEqual([
      { path: "layout", localizedAt: null, blockSlugs: ["hero"] },
      { path: "group.layout", localizedAt: null, blockSlugs: ["hero"] },
    ]);
  });
});
