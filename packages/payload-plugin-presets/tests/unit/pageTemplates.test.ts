import type { Field } from "payload";

import { describe, expect, it } from "vitest";

import { capturedFieldsOf } from "../../src/pageTemplates/capturedFields";
import {
  sanitizeContent,
  setAtPath,
  snapshotOf,
  valuesForLocale,
} from "../../src/pageTemplates/snapshot";
import type { CapturedField, Row } from "../../src/pageTemplates/types";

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

const PLAIN_HERO: CapturedField = { path: "hero", localizedAt: null, blockSlugs: ["hero"] };
const LOCALIZED_LAYOUT: CapturedField = {
  path: "layout",
  localizedAt: 0,
  blockSlugs: ["hero", "quote"],
};
const LAYOUT_IN_LOCALIZED_GROUP: CapturedField = {
  path: "group.layout",
  localizedAt: 0,
  blockSlugs: ["hero"],
};
const LAYOUT_IN_GROUP: CapturedField = {
  path: "content.layout",
  localizedAt: null,
  blockSlugs: ["hero"],
};
const LOCALIZED_LAYOUT_IN_GROUP: CapturedField = {
  path: "content.layout",
  localizedAt: 1,
  blockSlugs: ["hero"],
};
const LOCALE_CODES = ["en", "es"];

describe("snapshotOf", () => {
  it("captures plain and localized rows without their ids", () => {
    const document = {
      id: 1,
      title: "Home",
      hero: [{ id: "h1", blockType: "hero", title: "Hi" }],
      layout: {
        en: [{ id: "l1", blockType: "quote", quote: "Great" }],
        es: [{ id: "l2", blockType: "quote", quote: "Genial" }],
      },
      group: {
        en: { layout: [{ id: "g1", blockType: "hero", title: "One" }] },
        es: { layout: [{ id: "g2", blockType: "hero", title: "Uno" }] },
      },
    };

    expect(
      snapshotOf(document, [PLAIN_HERO, LOCALIZED_LAYOUT, LAYOUT_IN_LOCALIZED_GROUP], LOCALE_CODES)
    ).toEqual({
      hero: [{ blockType: "hero", title: "Hi" }],
      layout: {
        en: [{ blockType: "quote", quote: "Great" }],
        es: [{ blockType: "quote", quote: "Genial" }],
      },
      "group.layout": {
        en: [{ blockType: "hero", title: "One" }],
        es: [{ blockType: "hero", title: "Uno" }],
      },
    });
  });

  it("strips ids of arrays and blocks nested inside a row", () => {
    const document = {
      hero: [
        {
          id: "h1",
          blockType: "hero",
          links: [{ id: "a1", label: "Docs" }],
          inner: [{ id: "b1", blockType: "cta", buttons: [{ id: "c1", label: "Go" }] }],
        },
      ],
    };

    expect(snapshotOf(document, [PLAIN_HERO], LOCALE_CODES)).toEqual({
      hero: [
        {
          blockType: "hero",
          links: [{ label: "Docs" }],
          inner: [{ blockType: "cta", buttons: [{ label: "Go" }] }],
        },
      ],
    });
  });

  it("walks named groups and keeps only plain object rows", () => {
    const document = {
      content: { layout: [{ id: "r1", blockType: "hero" }, "stray", null] },
    };

    expect(snapshotOf(document, [LAYOUT_IN_GROUP], LOCALE_CODES)).toEqual({
      "content.layout": [{ blockType: "hero" }],
    });
  });

  it("leaves out fields and locales without rows", () => {
    const document = {
      layout: { en: [{ blockType: "quote" }], es: null },
      group: { en: { layout: "broken" } },
    };

    expect(
      snapshotOf(
        document,
        [PLAIN_HERO, LOCALIZED_LAYOUT, LAYOUT_IN_LOCALIZED_GROUP, LAYOUT_IN_GROUP],
        LOCALE_CODES
      )
    ).toEqual({
      layout: { en: [{ blockType: "quote" }] },
    });
  });

  it("leaves out a localized field read for a single locale", () => {
    const document = { layout: [{ id: "l1", blockType: "quote" }] };

    expect(snapshotOf(document, [LOCALIZED_LAYOUT], LOCALE_CODES)).toEqual({});
  });

  it("leaves out a localized named group read for a single locale", () => {
    const document = { group: { layout: [{ id: "g1", blockType: "hero" }] } };

    expect(snapshotOf(document, [LAYOUT_IN_LOCALIZED_GROUP], LOCALE_CODES)).toEqual({});
  });

  it("keeps only the locales the project has", () => {
    const document = {
      layout: { en: [{ blockType: "quote" }], fr: [{ blockType: "quote" }] },
    };

    expect(snapshotOf(document, [LOCALIZED_LAYOUT], LOCALE_CODES)).toEqual({
      layout: { en: [{ blockType: "quote" }] },
    });
  });

  it("leaves out localized fields when the project has no localization", () => {
    const document = {
      hero: [{ blockType: "hero" }],
      layout: { en: [{ blockType: "quote" }] },
    };

    expect(snapshotOf(document, [PLAIN_HERO, LOCALIZED_LAYOUT], undefined)).toEqual({
      hero: [{ blockType: "hero" }],
    });
  });

  it("reads a localized blocks field inside a named group back per locale", () => {
    const document = {
      content: {
        layout: {
          en: [{ id: "e1", blockType: "hero", title: "One" }],
          es: [{ id: "s1", blockType: "hero", title: "Uno" }],
        },
      },
    };

    const content = snapshotOf(document, [LOCALIZED_LAYOUT_IN_GROUP], LOCALE_CODES);

    expect(content).toEqual({
      "content.layout": {
        en: [{ blockType: "hero", title: "One" }],
        es: [{ blockType: "hero", title: "Uno" }],
      },
    });
    expect(valuesForLocale(content, [LOCALIZED_LAYOUT_IN_GROUP], "es", "en")).toEqual({
      rows: { "content.layout": [{ blockType: "hero", title: "Uno" }] },
      skipped: 0,
    });
  });
});

describe("sanitizeContent", () => {
  it("keeps only captured paths with arrays of plain object rows", () => {
    const raw = {
      hero: [{ id: "h1", blockType: "hero", links: [{ id: "a1", label: "Docs" }] }, 4, "x"],
      layout: { en: [{ blockType: "quote" }], es: "broken" },
      "group.layout": "broken",
      "content.layout": [{ blockType: "hero" }],
      injected: [{ blockType: "hero" }],
    };

    expect(
      sanitizeContent(raw, [PLAIN_HERO, LOCALIZED_LAYOUT, LAYOUT_IN_LOCALIZED_GROUP], LOCALE_CODES)
    ).toEqual({
      hero: [{ blockType: "hero", links: [{ label: "Docs" }] }],
      layout: { en: [{ blockType: "quote" }] },
    });
  });

  it("keeps only the locales the project has", () => {
    const raw = JSON.parse(
      '{"layout":{"en":[{"blockType":"quote"}],"fr":[{"blockType":"quote"}],"__proto__":[{"blockType":"quote"}],"constructor":[{"blockType":"quote"}]}}'
    );

    const content = sanitizeContent(raw, [LOCALIZED_LAYOUT], LOCALE_CODES);

    expect(content).toEqual({ layout: { en: [{ blockType: "quote" }] } });
    expect(Object.keys(content.layout ?? {})).toEqual(["en"]);
    expect(Object.getPrototypeOf(content.layout)).toBe(Object.prototype);
  });

  it("drops localized fields when the project has no localization", () => {
    const raw = { hero: [{ blockType: "hero" }], layout: { en: [{ blockType: "quote" }] } };

    expect(sanitizeContent(raw, [PLAIN_HERO, LOCALIZED_LAYOUT], undefined)).toEqual({
      hero: [{ blockType: "hero" }],
    });
  });

  it("drops localized fields stored as plain arrays and plain fields stored per locale", () => {
    const raw = {
      hero: { en: [{ blockType: "hero" }] },
      layout: [{ blockType: "quote" }],
    };

    expect(sanitizeContent(raw, [PLAIN_HERO, LOCALIZED_LAYOUT], LOCALE_CODES)).toEqual({});
  });

  it("returns empty content for anything but an object", () => {
    expect(sanitizeContent(null, [PLAIN_HERO], LOCALE_CODES)).toEqual({});
    expect(sanitizeContent([{ blockType: "hero" }], [PLAIN_HERO], LOCALE_CODES)).toEqual({});
    expect(sanitizeContent("hero", [PLAIN_HERO], LOCALE_CODES)).toEqual({});
  });
});

describe("valuesForLocale", () => {
  const content = {
    hero: [{ blockType: "hero", title: "Hi" }],
    layout: {
      en: [{ blockType: "quote", quote: "Great" }],
      es: [{ blockType: "quote", quote: "Genial" }],
    },
    "group.layout": { es: [{ blockType: "hero", title: "Uno" }] },
  };

  it("reads the rows of the requested locale", () => {
    expect(valuesForLocale(content, [PLAIN_HERO, LOCALIZED_LAYOUT], "es", "en")).toEqual({
      rows: {
        hero: [{ blockType: "hero", title: "Hi" }],
        layout: [{ blockType: "quote", quote: "Genial" }],
      },
      skipped: 0,
    });
  });

  it("falls back to the default locale", () => {
    expect(valuesForLocale(content, [LOCALIZED_LAYOUT], "fr", "en")).toEqual({
      rows: { layout: [{ blockType: "quote", quote: "Great" }] },
      skipped: 0,
    });
  });

  it("reads the default locale when no locale is requested", () => {
    expect(valuesForLocale(content, [LOCALIZED_LAYOUT], undefined, "en")).toEqual({
      rows: { layout: [{ blockType: "quote", quote: "Great" }] },
      skipped: 0,
    });
  });

  it("keeps an empty locale instead of falling back", () => {
    const emptySpanish = { layout: { en: [{ blockType: "quote" }], es: [] } };

    expect(valuesForLocale(emptySpanish, [LOCALIZED_LAYOUT], "es", "en")).toEqual({
      rows: { layout: [] },
      skipped: 0,
    });
  });

  it("never reads inherited locale keys", () => {
    expect(valuesForLocale(content, [LOCALIZED_LAYOUT], "constructor", "__proto__")).toEqual({
      rows: {},
      skipped: 0,
    });
  });

  it("leaves out a field with neither the locale nor the default locale", () => {
    expect(valuesForLocale(content, [LAYOUT_IN_LOCALIZED_GROUP], "fr", "en")).toEqual({
      rows: {},
      skipped: 0,
    });
  });

  it("drops and counts rows of blocks the field no longer allows", () => {
    const stale = {
      hero: [
        { id: "h1", blockType: "hero", links: [{ id: "a1", label: "Docs" }] },
        { blockType: "removed" },
        { title: "No type" },
        "stray" as unknown as Row,
      ],
    };

    expect(valuesForLocale(stale, [PLAIN_HERO], "en", "en")).toEqual({
      rows: { hero: [{ blockType: "hero", links: [{ label: "Docs" }] }] },
      skipped: 3,
    });
  });

  it("drops rows whose block type is only inherited", () => {
    const inherited = { hero: [Object.create({ blockType: "hero" })] };

    expect(valuesForLocale(inherited, [PLAIN_HERO], undefined, undefined)).toEqual({
      rows: { hero: [] },
      skipped: 1,
    });
  });

  it("reads plain fields when the project has no localization", () => {
    const plain = {
      hero: [{ blockType: "hero" }],
      "content.layout": [{ blockType: "hero" }],
    };

    expect(valuesForLocale(plain, [PLAIN_HERO, LAYOUT_IN_GROUP], undefined, undefined)).toEqual({
      rows: { hero: [{ blockType: "hero" }], "content.layout": [{ blockType: "hero" }] },
      skipped: 0,
    });
  });
});

describe("setAtPath", () => {
  it("sets a top-level value", () => {
    expect(setAtPath({ title: "Home" }, "layout", [1])).toEqual({ title: "Home", layout: [1] });
  });

  it("creates the objects along the path", () => {
    expect(setAtPath({ title: "Home" }, "content.layout", [1])).toEqual({
      title: "Home",
      content: { layout: [1] },
    });
  });

  it("keeps sibling values and leaves the input untouched", () => {
    const target = { content: { intro: "Hi", layout: [0] }, title: "Home" };

    const updated = setAtPath(target, "content.layout", [1]);

    expect(updated).toEqual({ content: { intro: "Hi", layout: [1] }, title: "Home" });
    expect(target).toEqual({ content: { intro: "Hi", layout: [0] }, title: "Home" });
    expect(updated.content).not.toBe(target.content);
  });

  it("replaces a value that is not an object along the path", () => {
    expect(setAtPath({ content: "broken" }, "content.layout", [1])).toEqual({
      content: { layout: [1] },
    });
  });
});
