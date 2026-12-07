import { describe, expect, it } from "vitest";

import type { BlockLike, BlockSlug, FieldLike } from "./types.js";
import { projectFieldsToFieldLike } from "./projectFieldLike.js";
import { referencedBlocks } from "./referencedBlocks.js";
import { inlineBlocks, walkSchema } from "./walkSchema.js";

const sectionsByReference = (blockReferences: (BlockLike | BlockSlug)[]): FieldLike => ({
  type: "blocks",
  name: "sections",
  blocks: [],
  blockReferences,
});

const hero: BlockLike = {
  slug: "hero",
  fields: [{ type: "text", name: "heading", localized: true }],
};

const referencing = (slug: BlockSlug, to: BlockSlug[]): BlockLike => {
  return {
    slug,
    fields: [{ type: "blocks", name: "inner", blocks: [], blockReferences: to }],
  };
};

describe("projectFieldsToFieldLike — blockReferences", () => {
  it("resolves a slug against the shared blocks", () => {
    const [sections] = projectFieldsToFieldLike([sectionsByReference(["hero"])], [hero]);

    expect(sections).toEqual({
      type: "blocks",
      name: "sections",
      blocks: [{ slug: "hero", fields: [{ type: "text", name: "heading", localized: true }] }],
    });
  });

  it("projects a Block object given inline in blockReferences", () => {
    const [sections] = projectFieldsToFieldLike([
      sectionsByReference([{ slug: "cta", fields: [{ type: "text", name: "label" }] }]),
    ]);

    expect(sections.blocks).toEqual([{ slug: "cta", fields: [{ type: "text", name: "label" }] }]);
  });

  it("drops a slug no shared block defines, keeping the ones it can resolve", () => {
    const [sections] = projectFieldsToFieldLike([sectionsByReference(["ghost", "hero"])], [hero]);

    expect(sections.blocks?.map((block) => block.slug)).toEqual(["hero"]);
  });

  it("per use: a block that references itself by slug gets its open projection back", () => {
    const section: BlockLike = {
      slug: "section",
      fields: [
        { type: "text", name: "title", localized: true },
        { type: "blocks", name: "children", blocks: [], blockReferences: ["section"] },
      ],
    };

    const [sections] = projectFieldsToFieldLike([sectionsByReference(["section"])], [section]);

    const projected = sections.blocks?.[0];
    expect(projected?.fields[0]).toEqual({ type: "text", name: "title", localized: true });
    expect(projected?.fields[1].blocks?.[0]).toBe(projected);
  });

  it("per use: two uses of one slug get two distinct projections", () => {
    const [first, second] = projectFieldsToFieldLike(
      [sectionsByReference(["hero"]), { ...sectionsByReference(["hero"]), name: "more" }],
      [hero]
    );

    expect(first.blocks?.[0]).toEqual(second.blocks?.[0]);
    expect(first.blocks?.[0]).not.toBe(second.blocks?.[0]);
  });

  it("per use: A referencing B referencing A gets the open A back", () => {
    const [sections] = projectFieldsToFieldLike(
      [sectionsByReference(["a"])],
      [referencing("a", ["b"]), referencing("b", ["a"])]
    );

    const projectedA = sections.blocks?.[0];
    const projectedB = projectedA?.fields[0].blocks?.[0];
    expect(projectedB?.slug).toBe("b");
    expect(projectedB?.fields[0].blocks?.[0]).toBe(projectedA);
  });

  it("per use: an inline block holding its own slug as a string resolves to the definition", () => {
    const definition: BlockLike = {
      slug: "x",
      fields: [{ type: "text", name: "fromDefinition", localized: true }],
    };
    const inline: BlockLike = {
      slug: "x",
      fields: [
        { type: "text", name: "fromInline" },
        { type: "blocks", name: "inner", blocks: [], blockReferences: ["x"] },
      ],
    };

    const [sections] = projectFieldsToFieldLike([sectionsByReference([inline])], [definition]);

    const projectedInline = sections.blocks?.[0];
    const resolved = projectedInline?.fields[1].blocks?.[0];
    expect(resolved).not.toBe(projectedInline);
    expect(resolved?.fields).toEqual([{ type: "text", name: "fromDefinition", localized: true }]);
  });

  it("per use: an inline block that holds itself comes to an end with its open projection", () => {
    const nest: BlockLike = { slug: "nest", fields: [{ type: "text", name: "text" }] };
    nest.fields.push({ type: "blocks", name: "children", blocks: [nest] });

    const [sections] = projectFieldsToFieldLike([
      { type: "blocks", name: "sections", blocks: [nest] },
    ]);

    const projected = sections.blocks?.[0];
    expect(projected?.fields[1].blocks?.[0]).toBe(projected);
  });

  it("per use: on a diamond, every block use the schema walk visits has its own projection", () => {
    const d: BlockLike = { slug: "d", fields: [{ type: "text", name: "leaf", localized: true }] };
    const shared = [
      referencing("a", ["b", "c"]),
      referencing("b", ["d"]),
      referencing("c", ["d"]),
      d,
    ];
    const source = [sectionsByReference(["a"])];

    const projected = projectFieldsToFieldLike(source, shared);

    const sourcePaths: string[] = [];
    let sourceBlockUses = 0;
    walkSchema(source, {
      blocksOf: referencedBlocks(shared),
      visit: (node) => {
        sourcePaths.push(node.path.join("."));
        if (node.kind === "element" && node.block) sourceBlockUses += 1;
      },
    });
    const copyPaths: string[] = [];
    const copyBlocks = new Set<BlockLike>();
    walkSchema(projected, {
      blocksOf: inlineBlocks,
      visit: (node) => {
        copyPaths.push(node.path.join("."));
        if (node.kind === "element" && node.block) copyBlocks.add(node.block);
      },
    });
    expect(copyPaths).toEqual(sourcePaths);
    expect(copyBlocks.size).toBe(sourceBlockUses);
  });

  it("is independent of the shared block's source (sanitize's delete localized)", () => {
    const source = structuredClone(hero);

    const [sections] = projectFieldsToFieldLike([sectionsByReference(["hero"])], [source]);
    delete source.fields[0].localized;

    expect(sections.blocks?.[0].fields[0].localized).toBe(true);
  });
});
