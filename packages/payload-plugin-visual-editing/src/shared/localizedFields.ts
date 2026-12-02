import { isPlainObject } from "./plainObject.js";

export type BlocksOfTheProject = Readonly<Record<string, unknown>>;

const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

const blocksOf = (field: Record<string, unknown>, referencedBlocks: BlocksOfTheProject) =>
  [...listOf(field.blockReferences), ...listOf(field.blocks)].map((block) =>
    typeof block === "string" ? referencedBlocks[block] : block
  );

export const holdsALocalizedField = (
  fields: readonly unknown[],
  referencedBlocks: BlocksOfTheProject
): boolean =>
  fields.filter(isPlainObject).some((field) => {
    if (field.localized === true) return true;
    const below = [
      ...listOf(field.fields),
      ...listOf(field.tabs).flatMap((tab) => (isPlainObject(tab) ? listOf(tab.fields) : [])),
      ...blocksOf(field, referencedBlocks).flatMap((block) =>
        isPlainObject(block) ? listOf(block.fields) : []
      ),
    ];
    return holdsALocalizedField(below, referencedBlocks);
  });
