import { toWords } from "payload/shared";

import {
  type PathSegment,
  elementSegment,
  makeIdPath,
} from "../../../core/domain/content-projection/idPath.js";
import {
  isTranslatableLeaf,
  leafSourceText,
} from "../../../core/domain/content-projection/translatableLeaf.js";
import {
  type ChildCursor,
  type FieldLike,
  type FieldWalker,
  ARRAY_ELEMENT,
  blockElement,
  elementName,
  resolveBlockFields,
  walkFields,
} from "../../../core/kernel/field-traversal/index.js";
import { isObject } from "../../../core/kernel/utils/isObject.js";
import type { LeafAddress } from "../../../types/wire/primitives.js";
import type { TreeNode } from "../../../types/wire/DocumentTranslationState.js";

import type { CollectionPresentation } from "./collectionPresentation.js";

type RowStorage = "shared" | "underLocalizedGroup" | "insideOwnRow";

type Cursor = {
  data: Record<string, unknown>;
  addressSegments: PathSegment[];
  configPath: string[];
  rowStorage: RowStorage;
};

const isOwnRowsList = (field: FieldLike, storage: RowStorage): boolean => {
  return (
    storage !== "insideOwnRow" && (field.localized === true || storage === "underLocalizedGroup")
  );
};

type Walk = FieldWalker<Cursor, TreeNode>;
type ListField = Parameters<Walk["enterList"]>[0];

class TreeBuilder implements Walk {
  private readonly presentation: CollectionPresentation;

  constructor(presentation: CollectionPresentation) {
    this.presentation = presentation;
  }

  enterObject(field: Parameters<Walk["enterObject"]>[0], cursor: Cursor): Cursor | "skip" {
    const value = cursor.data[field.name];
    if (!isObject(value)) return "skip";
    return {
      data: value,
      addressSegments: [...cursor.addressSegments, { kind: "key", name: field.name }],
      configPath: [...cursor.configPath, field.name],
      rowStorage:
        cursor.rowStorage === "shared" && field.localized === true
          ? "underLocalizedGroup"
          : cursor.rowStorage,
    };
  }

  enterList(field: ListField, cursor: Cursor): ChildCursor<Cursor>[] | "skip" {
    const value = cursor.data[field.name];
    if (!Array.isArray(value)) return "skip";
    const isBlocks = field.type === "blocks";
    const segments: PathSegment[] = [...cursor.addressSegments, { kind: "key", name: field.name }];
    const path = [...cursor.configPath, field.name];
    const rowStorage: RowStorage = isOwnRowsList(field, cursor.rowStorage)
      ? "insideOwnRow"
      : cursor.rowStorage;

    const children: ChildCursor<Cursor>[] = [];
    value.forEach((item, index) => {
      if (!isObject(item)) return;
      const fields = isBlocks ? resolveBlockFields(field, item) : field.fields;
      if (!fields) return;
      const token =
        isBlocks && typeof item.blockType === "string"
          ? blockElement(item.blockType)
          : ARRAY_ELEMENT;
      children.push({
        cursor: {
          data: item,
          addressSegments: [...segments, elementSegment(item, isBlocks, index)],
          configPath: [...path, token],
          rowStorage,
        },
        fields,
        key: index,
      });
    });
    return children;
  }

  leaf(field: Parameters<Walk["leaf"]>[0], cursor: Cursor): TreeNode | undefined {
    if (!isTranslatableLeaf(field)) return undefined;
    if (leafSourceText(field, cursor.data[field.name]) === null) return undefined;

    const path = [...cursor.configPath, field.name];
    return {
      kind: "leaf",
      label: this.labelAt(path),
      address: makeIdPath([...cursor.addressSegments, { kind: "key", name: field.name }]),
      required: this.presentation.at(path)?.required ?? false,
    };
  }

  combine(
    container: Parameters<Walk["combine"]>[0],
    children: Parameters<Walk["combine"]>[1],
    cursor: Cursor
  ): TreeNode | undefined {
    const nodes = children.map((child) => child.out);
    if (container.kind === "root")
      return { kind: "group", label: "", address: "", children: nodes };
    const own = makeIdPath(cursor.addressSegments);
    if (container.kind === "object") return this.groupOf(cursor.configPath, own, nodes);
    if (container.kind === "element")
      return this.elementOf(container.key, cursor.configPath, own, nodes);
    return this.listOf(container.field, container.key, cursor, nodes);
  }

  private labelAt(path: readonly string[]): string {
    const last = path[path.length - 1] ?? "";
    return this.presentation.at(path)?.label ?? toWords(elementName(last));
  }

  private groupOf(
    path: readonly string[],
    address: LeafAddress,
    children: readonly TreeNode[]
  ): TreeNode | undefined {
    if (children.length === 0) return undefined;
    return { kind: "group", label: this.labelAt(path), address, children };
  }

  private elementOf(
    key: string | number,
    path: readonly string[],
    address: LeafAddress,
    children: readonly TreeNode[]
  ): TreeNode | undefined {
    if (children.length === 0) return undefined;
    return { kind: "group", label: `${this.labelAt(path)} ${Number(key) + 1}`, address, children };
  }

  private listOf(
    field: ListField,
    key: string,
    parent: Cursor,
    children: readonly TreeNode[]
  ): TreeNode | undefined {
    if (children.length === 0) return undefined;
    const path = [...parent.configPath, key];
    const address = makeIdPath([...parent.addressSegments, { kind: "key", name: key }]);
    if (!isOwnRowsList(field, parent.rowStorage)) return this.groupOf(path, address, children);
    return { kind: "own-rows", label: this.labelAt(path), address, children };
  }
}

export function documentTree(input: {
  document: Record<string, unknown>;
  schema: FieldLike[];
  presentation: CollectionPresentation;
}): TreeNode[] {
  const root = walkFields<Cursor, TreeNode>(
    input.schema,
    { data: input.document, addressSegments: [], configPath: [], rowStorage: "shared" },
    new TreeBuilder(input.presentation)
  );
  return root !== undefined && root.kind === "group" ? [...root.children] : [];
}
