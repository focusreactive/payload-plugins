import type { BlockSlug } from "./types.js";

type ReferencingField<B> = {
  blocks?: readonly B[];
  blockReferences?: readonly (B | BlockSlug)[];
};

export const referencedBlocks = <B extends { slug: BlockSlug }>(
  blocks: readonly B[]
): ((field: ReferencingField<B>) => readonly B[]) => {
  const bySlug = new Map(blocks.map((block) => [block.slug, block]));
  return (field) => {
    return (field.blockReferences ?? field.blocks ?? []).flatMap((entry) => {
      if (typeof entry !== "string") return [entry];
      return bySlug.get(entry) ?? [];
    });
  };
};
