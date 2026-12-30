export type FieldOperation = "create" | "read" | "update";

export interface AccessibleField {
  name?: string;
  access?: Partial<Record<FieldOperation, unknown>>;
}

interface BlockNode {
  slug: string;
  fields?: FieldNode[];
  flattenedFields?: FieldNode[];
}

interface FieldNode extends AccessibleField {
  fields?: FieldNode[];
  flattenedFields?: FieldNode[];
  tabs?: FieldNode[];
  blocks?: (BlockNode | string)[];
  blockReferences?: (BlockNode | string)[];
}

export type BlocksBySlug = ReadonlyMap<string, BlockNode>;

export const blocksBySlug = (blocks: readonly unknown[] | undefined): BlocksBySlug =>
  new Map((blocks as BlockNode[] | undefined)?.map((block) => [block.slug, block]));

class Collector {
  readonly out = new Map<string, Set<AccessibleField>>();
  private readonly blocks: BlocksBySlug;
  private readonly inside = new Set<BlockNode>();

  constructor(blocks: BlocksBySlug) {
    this.blocks = blocks;
  }

  private add(field: FieldNode, prefix: string) {
    if (!field.name) return "";
    const path = `${prefix}${field.name}`;
    this.out.set(path, (this.out.get(path) ?? new Set()).add(field));
    return path;
  }

  collect(fields: readonly FieldNode[] | undefined, prefix: string) {
    for (const field of fields ?? []) {
      const path = this.add(field, prefix);
      const childPrefix = field.name ? `${path}.` : prefix;
      this.collect(field.fields, childPrefix);
      this.collect(field.flattenedFields, childPrefix);
      for (const tab of field.tabs ?? []) {
        const tabPath = this.add(tab, prefix);
        const tabPrefix = tabPath ? `${tabPath}.` : prefix;
        this.collect(tab.fields, tabPrefix);
        this.collect(tab.flattenedFields, tabPrefix);
      }
      for (const entry of [...(field.blocks ?? []), ...(field.blockReferences ?? [])]) {
        this.block(typeof entry === "string" ? this.blocks.get(entry) : entry, `${path}.`);
      }
    }
  }

  block(block: BlockNode | undefined, prefix: string) {
    if (!block || this.inside.has(block)) {
      return;
    }
    this.inside.add(block);
    this.collect(block.fields, `${prefix}${block.slug}.`);
    this.collect(block.flattenedFields, `${prefix}${block.slug}.`);
    this.inside.delete(block);
  }
}

// Sanitized configs hold each data field twice (fields and flattenedFields), and blocks referenced by slug live once in config.blocks; every copy must be found by the same path.
export const fieldsByPath = (
  entity: { fields: unknown[]; flattenedFields?: unknown[] },
  blocks: BlocksBySlug
) => {
  const collector = new Collector(blocks);
  collector.collect(entity.fields as FieldNode[], "");
  collector.collect(entity.flattenedFields as FieldNode[] | undefined, "");
  return collector.out;
};
