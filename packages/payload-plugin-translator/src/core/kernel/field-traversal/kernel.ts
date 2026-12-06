import { hasFields, isBlockItem, isTabsField } from "./guards.js";
import {
  fieldAffectsData,
  fieldIsArrayType,
  fieldIsBlockType,
  fieldIsGroupType,
  tabHasName,
} from "./predicates.js";
import type {
  BlocksFieldLike,
  FieldLike,
  FieldStructure,
  LeafField,
  TabLike,
  TabScope,
} from "./types.js";

export function classifyField(field: FieldLike): FieldStructure {
  if (isTabsField(field)) {
    return { kind: "tabs", field };
  }

  if (!fieldAffectsData(field)) {
    return hasFields(field)
      ? { kind: "transparent", fields: field.fields }
      : { kind: "presentational" };
  }

  if (fieldIsGroupType(field)) {
    return { kind: "group", name: field.name, fields: field.fields, field };
  }

  if (fieldIsArrayType(field)) {
    return { kind: "array", name: field.name, fields: field.fields, field };
  }

  if (fieldIsBlockType(field)) {
    return { kind: "blocks", name: field.name, field };
  }

  const leaf = field as LeafField;
  return { kind: "leaf", name: leaf.name, field: leaf };
}

export function tabScopes<T extends TabLike>(field: { tabs: T[] }): TabScope<T>[] {
  const scopes: TabScope<T>[] = [];
  for (const tab of field.tabs) {
    if (tabHasName(tab)) {
      scopes.push({ named: true, tab });
      continue;
    }
    const { fields } = tab;
    if (Array.isArray(fields)) scopes.push({ named: false, fields });
  }
  return scopes;
}

export function resolveBlockFields(field: BlocksFieldLike, item: unknown): FieldLike[] | null {
  if (!isBlockItem(item)) return null;
  const block = field.blocks.find((candidate) => candidate.slug === item.blockType);
  return block ? block.fields : null;
}
