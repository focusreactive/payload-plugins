import { describe, expect, it } from "vitest";

import { referencedBlocks } from "../referencedBlocks.js";
import type { BlockLike } from "../types.js";

const hero: BlockLike = { slug: "hero", fields: [{ type: "text", name: "heading" }] };
const cta: BlockLike = { slug: "cta", fields: [{ type: "text", name: "label" }] };

describe("referencedBlocks", () => {
  it("resolves a slug to the config block of that slug itself, not a copy", () => {
    const blocksOf = referencedBlocks([hero, cta]);

    const resolved = blocksOf({ blockReferences: ["cta"] });
    expect(resolved).toHaveLength(1);
    expect(resolved[0]).toBe(cta);
  });

  it("skips a slug no config block defines, without throwing", () => {
    const blocksOf = referencedBlocks([hero]);

    const resolved = blocksOf({ blockReferences: ["ghost", "hero"] });
    expect(resolved).toHaveLength(1);
    expect(resolved[0]).toBe(hero);
  });

  it("returns an object entry as the same object", () => {
    const inline: BlockLike = { slug: "hero", fields: [] };
    const blocksOf = referencedBlocks([hero]);

    const resolved = blocksOf({ blockReferences: [inline] });
    expect(resolved).toHaveLength(1);
    expect(resolved[0]).toBe(inline);
  });

  it("returns one object listed as a config block and as an object entry as that object for both entries", () => {
    const blocksOf = referencedBlocks([hero]);

    const resolved = blocksOf({ blockReferences: [hero, "hero"] });
    expect(resolved).toHaveLength(2);
    expect(resolved[0]).toBe(hero);
    expect(resolved[1]).toBe(hero);
  });

  it("prefers blockReferences over blocks", () => {
    const blocksOf = referencedBlocks([hero]);

    const resolved = blocksOf({ blocks: [cta], blockReferences: ["hero"] });
    expect(resolved).toHaveLength(1);
    expect(resolved[0]).toBe(hero);
  });

  it("prefers an empty blockReferences over a non-empty blocks", () => {
    const blocksOf = referencedBlocks([hero]);

    expect(blocksOf({ blocks: [cta], blockReferences: [] })).toEqual([]);
  });

  it("reads blocks when there are no blockReferences, handing back the block itself", () => {
    const blocksOf = referencedBlocks([hero]);

    const resolved = blocksOf({ blocks: [cta] });
    expect(resolved).toHaveLength(1);
    expect(resolved[0]).toBe(cta);
  });

  it("offers nothing for a list with neither", () => {
    const blocksOf = referencedBlocks([hero]);

    expect(blocksOf({})).toEqual([]);
  });
});
