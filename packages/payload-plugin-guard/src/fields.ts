export type FieldOperation = "create" | "read" | "update";

export interface AccessibleField {
  name?: string;
  access?: Partial<Record<FieldOperation, unknown>>;
}

interface FieldNode extends AccessibleField {
  fields?: FieldNode[];
  flattenedFields?: FieldNode[];
  tabs?: { name?: string; fields?: FieldNode[]; flattenedFields?: FieldNode[] }[];
  blocks?: ({ slug: string; fields?: FieldNode[]; flattenedFields?: FieldNode[] } | string)[];
}

const collect = (
  fields: readonly FieldNode[] | undefined,
  prefix: string,
  out: Map<string, Set<AccessibleField>>
) => {
  for (const field of fields ?? []) {
    const path = field.name ? `${prefix}${field.name}` : "";
    if (field.name) {
      const objects = out.get(path) ?? new Set();
      objects.add(field);
      out.set(path, objects);
    }
    const childPrefix = field.name ? `${path}.` : prefix;
    collect(field.fields, childPrefix, out);
    collect(field.flattenedFields, childPrefix, out);
    for (const tab of field.tabs ?? []) {
      const tabPrefix = tab.name ? `${prefix}${tab.name}.` : prefix;
      collect(tab.fields, tabPrefix, out);
      collect(tab.flattenedFields, tabPrefix, out);
    }
    for (const block of field.blocks ?? []) {
      if (typeof block === "object") {
        collect(block.fields, `${path}.${block.slug}.`, out);
        collect(block.flattenedFields, `${path}.${block.slug}.`, out);
      }
    }
  }
};

// Sanitized configs hold each data field twice (fields and flattenedFields); both copies must be found by the same path.
export const fieldsByPath = (entity: { fields: unknown[]; flattenedFields?: unknown[] }) => {
  const out = new Map<string, Set<AccessibleField>>();
  collect(entity.fields as FieldNode[], "", out);
  collect(entity.flattenedFields as FieldNode[] | undefined, "", out);
  return out;
};
