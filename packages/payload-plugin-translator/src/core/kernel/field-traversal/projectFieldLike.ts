import { referencedBlocks } from "./referencedBlocks.js";
import type { BlockLike, FieldLike, TabLike } from "./types.js";

class FieldProjection {
  private readonly blocksOf: (field: FieldLike) => readonly BlockLike[];
  private readonly openOnPath = new Map<BlockLike, BlockLike>();

  constructor(sharedBlocks: readonly BlockLike[]) {
    this.blocksOf = referencedBlocks(sharedBlocks);
  }

  private field(field: FieldLike): FieldLike {
    const out: FieldLike = { type: field.type };
    if (field.name !== undefined) out.name = field.name;
    if (field.localized !== undefined) out.localized = field.localized;
    if (field.custom !== undefined) out.custom = field.custom;
    if (field.fields) out.fields = this.fields(field.fields);
    if (field.blockReferences || field.blocks) {
      out.blocks = this.blocksOf(field).map((block) => this.block(block));
    }
    if (field.tabs) {
      out.tabs = field.tabs.map((tab) => {
        const projected: TabLike = { fields: this.fields(tab.fields) };
        if (tab.name !== undefined) projected.name = tab.name;
        if (tab.localized !== undefined) projected.localized = tab.localized;
        return projected;
      });
    }
    return out;
  }

  fields(fields: FieldLike[]): FieldLike[] {
    return fields.map((field) => this.field(field));
  }

  private block(definition: BlockLike): BlockLike {
    const open = this.openOnPath.get(definition);
    if (open) return open;

    const projected: BlockLike = { slug: definition.slug, fields: [] };
    this.openOnPath.set(definition, projected);
    projected.fields = this.fields(definition.fields);
    this.openOnPath.delete(definition);
    return projected;
  }
}

/**
 * Deep-project a field schema into an independent {@link FieldLike} tree holding only the properties this
 * layer reads, so Payload's sanitizer, which deletes `localized` in place, cannot change it afterwards.
 * `structuredClone` cannot do this: field definitions embed Lexical editor configs holding functions.
 *
 * A `blockReferences` field comes out as a plain `blocks` list; a slug resolves against `sharedBlocks` and
 * is dropped when nothing defines it. Every use of a block is projected into a separate object, so a change
 * made to one use never reaches another; a block reached again inside itself gets back the copy still
 * being built, so the result may be cyclic and a walk must stop on the data or on a cycle guard.
 *
 * `custom` is shared with the source by reference: Payload's sanitize does not mutate it.
 *
 * @param fields - The source field list (Payload's `Field[]` is structurally assignable to `FieldLike[]`).
 * @param sharedBlocks - The config-level blocks (`config.blocks`) a `blockReferences` slug points into.
 * @returns A new, independent `FieldLike[]` unaffected by later mutation of the source objects.
 * @since 0.9.1
 */
export function projectFieldsToFieldLike(
  fields: FieldLike[],
  sharedBlocks: readonly BlockLike[] = []
): FieldLike[] {
  return new FieldProjection(sharedBlocks).fields(fields);
}
