import { describe, expect, it } from "vitest";
import type { Block, CollectionConfig, Config, Field, FieldHookArgs } from "payload";

import { configureRowLinks } from "../RowLinks.wiring.js";

const LINK = "translatorKitSource";

type Fields = Field[];

const collection = (fields: Fields, slug = "pages"): CollectionConfig => {
  return { slug, fields };
};

const run = (collections: CollectionConfig[], blocks: Block[] = [], managed = ["pages"]) => {
  return configureRowLinks({ collections: new Set(managed), globals: new Set() })({
    collections,
    blocks,
  } as unknown as Config);
};

const names = (fields: readonly Field[] | undefined): string[] => {
  return (fields ?? []).flatMap((field) => ("name" in field ? [field.name] : []));
};

const hasLink = (fields: readonly Field[] | undefined): boolean => {
  return names(fields).includes(LINK);
};

const linkIn = (fields: readonly Field[] | undefined): Field | undefined => {
  return (fields ?? []).find((field) => "name" in field && field.name === LINK);
};

const label = (): Field => {
  return { name: "label", type: "text", localized: true };
};

describe("configureRowLinks — which row types carry the link", () => {
  it("a localized array's rows", () => {
    const items: Field = { name: "items", type: "array", localized: true, fields: [label()] };
    run([collection([items])]);

    expect(hasLink(items.fields)).toBe(true);
  });

  it("not a shared array's rows", () => {
    const items: Field = { name: "items", type: "array", fields: [label()] };
    run([collection([items])]);

    expect(hasLink(items.fields)).toBe(false);
  });

  it("an array under a localized group", () => {
    const cards: Field = { name: "cards", type: "array", fields: [label()] };
    run([collection([{ name: "box", type: "group", localized: true, fields: [cards] }])]);

    expect(hasLink(cards.fields)).toBe(true);
  });

  it("not an array under a shared named group", () => {
    const cards: Field = { name: "cards", type: "array", fields: [label()] };
    run([collection([{ name: "box", type: "group", fields: [cards] }])]);

    expect(hasLink(cards.fields)).toBe(false);
  });

  it("an array under a localized named tab", () => {
    const notes: Field = { name: "notes", type: "array", fields: [label()] };
    run([
      collection([{ type: "tabs", tabs: [{ name: "extra", localized: true, fields: [notes] }] }]),
    ]);

    expect(hasLink(notes.fields)).toBe(true);
  });

  it("not an array under a shared named tab", () => {
    const notes: Field = { name: "notes", type: "array", fields: [label()] };
    run([collection([{ type: "tabs", tabs: [{ name: "extra", fields: [notes] }] }])]);

    expect(hasLink(notes.fields)).toBe(false);
  });

  it("a localized array seen through a row, a collapsible, an unnamed group and an unnamed tab", () => {
    const inRow: Field = { name: "a", type: "array", localized: true, fields: [label()] };
    const inCollapsible: Field = { name: "b", type: "array", localized: true, fields: [label()] };
    const inGroup: Field = { name: "c", type: "array", localized: true, fields: [label()] };
    const inTab: Field = { name: "d", type: "array", localized: true, fields: [label()] };
    run([
      collection([
        { type: "row", fields: [inRow] },
        { type: "collapsible", label: "More", fields: [inCollapsible] },
        { type: "group", label: "Unnamed", fields: [inGroup] },
        { type: "tabs", tabs: [{ label: "Plain", fields: [inTab] }] },
      ]),
    ]);

    expect([inRow, inCollapsible, inGroup, inTab].map((field) => hasLink(field.fields))).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  it("every inline block of a localized blocks field", () => {
    const hero: Block = { slug: "hero", fields: [label()] };
    const cta: Block = { slug: "cta", fields: [label()] };
    run([collection([{ name: "sections", type: "blocks", localized: true, blocks: [hero, cta] }])]);

    expect([hasLink(hero.fields), hasLink(cta.fields)]).toEqual([true, true]);
  });

  it("not the blocks of a shared blocks field", () => {
    const hero: Block = { slug: "hero", fields: [label()] };
    run([collection([{ name: "sections", type: "blocks", blocks: [hero] }])]);

    expect(hasLink(hero.fields)).toBe(false);
  });

  it("a config-level block referenced from a localized blocks field, in its one definition", () => {
    const hero: Block = { slug: "hero", fields: [label()] };
    run(
      [
        collection([
          {
            name: "sections",
            type: "blocks",
            localized: true,
            blocks: [],
            blockReferences: ["hero"],
          },
        ]),
      ],
      [hero]
    );

    expect(hasLink(hero.fields)).toBe(true);
  });

  it("not a config-level block referenced only from shared blocks fields", () => {
    const hero: Block = { slug: "hero", fields: [label()] };
    run(
      [collection([{ name: "sections", type: "blocks", blocks: [], blockReferences: ["hero"] }])],
      [hero]
    );

    expect(hasLink(hero.fields)).toBe(false);
  });

  it("a nested list inside a per-locale row, whatever its own flag", () => {
    const subs: Field = { name: "subs", type: "array", fields: [label()] };
    run([collection([{ name: "items", type: "array", localized: true, fields: [label(), subs] }])]);

    expect(hasLink(subs.fields)).toBe(true);
  });

  it("not a nested list inside a shared row", () => {
    const subs: Field = { name: "subs", type: "array", fields: [label()] };
    run([collection([{ name: "items", type: "array", fields: [label(), subs] }])]);

    expect(hasLink(subs.fields)).toBe(false);
  });

  it("an array under a localized group inside a shared array's row — but not the shared row", () => {
    const deep: Field = { name: "deep", type: "array", fields: [label()] };
    const items: Field = {
      name: "items",
      type: "array",
      fields: [{ name: "box", type: "group", localized: true, fields: [deep] }],
    };
    run([collection([items])]);

    expect([hasLink(items.fields), hasLink(deep.fields)]).toEqual([false, true]);
  });

  it("a block inside a block of a localized blocks field", () => {
    const inner: Block = { slug: "inner", fields: [label()] };
    const outer: Block = {
      slug: "outer",
      fields: [{ name: "children", type: "blocks", blocks: [inner] }],
    };
    run([collection([{ name: "sections", type: "blocks", localized: true, blocks: [outer] }])]);

    expect([hasLink(outer.fields), hasLink(inner.fields)]).toEqual([true, true]);
  });

  it("only on managed collections", () => {
    const items: Field = { name: "items", type: "array", localized: true, fields: [label()] };
    run([collection([items], "users")]);

    expect(hasLink(items.fields)).toBe(false);
  });
});

describe("configureRowLinks — what the link field is", () => {
  const linkOf = () => {
    const items: Field = { name: "items", type: "array", localized: true, fields: [label()] };
    run([collection([items])]);
    return linkIn(items.fields);
  };

  it("a hidden, non-localized text field carrying the plugin's mark", () => {
    expect(linkOf()).toMatchObject({
      type: "text",
      admin: { hidden: true },
      custom: { translatorKitField: true },
    });
    expect(linkOf()).not.toHaveProperty("localized", true);
  });

  it("is cleared when a document is duplicated", async () => {
    const link = linkOf();
    const hooks = link && "hooks" in link ? link.hooks?.beforeDuplicate : undefined;

    expect(hooks).toHaveLength(1);
    expect(await hooks?.[0]?.({ value: "a1" } as unknown as FieldHookArgs)).toBeNull();
  });

  it("is added once when the same config is applied twice", () => {
    const items: Field = { name: "items", type: "array", localized: true, fields: [label()] };
    const pages = collection([items]);
    run([pages]);
    run([pages]);

    expect(names(items.fields).filter((name) => name === LINK)).toHaveLength(1);
  });

  it("is added once to a config-level block referenced from two per-locale lists", () => {
    const hero: Block = { slug: "hero", fields: [label()] };
    run(
      [
        collection([
          { name: "a", type: "blocks", localized: true, blocks: [], blockReferences: ["hero"] },
          { name: "b", type: "blocks", localized: true, blocks: [], blockReferences: ["hero"] },
        ]),
      ],
      [hero]
    );

    expect(names(hero.fields).filter((name) => name === LINK)).toHaveLength(1);
  });
});
