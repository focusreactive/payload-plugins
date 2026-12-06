import { elementSegment, type PathSegment } from "../../core/domain/content-projection/idPath.js";
import {
  type ArrayFieldLike,
  type BlocksFieldLike,
  type FieldLike,
  classifyField,
  resolveBlockFields,
  tabScopes,
} from "../../core/kernel/field-traversal/index.js";
import { asObject } from "../../core/kernel/utils/asObject.js";
import { isObject } from "../../core/kernel/utils/isObject.js";
import type { Step, StepChild } from "../../traversal/index.js";
import type { PayloadFieldsCursor } from "./PayloadFields.types.js";

const key = (name: string): PathSegment => ({ kind: "key", name });

type Child = StepChild<FieldLike, PayloadFieldsCursor>;

const intoObject = (name: string, fields: FieldLike[], cursor: PayloadFieldsCursor): Child[] => {
  const data = cursor.data[name];
  if (!isObject(data)) return [];
  return [
    {
      nodes: fields,
      cursor: { data, source: asObject(cursor.source[name]) },
      segments: [key(name)],
    },
  ];
};

const intoList = (
  field: ArrayFieldLike | BlocksFieldLike,
  name: string,
  cursor: PayloadFieldsCursor
): Child[] => {
  const data = cursor.data[name];
  if (!Array.isArray(data)) return [];

  const sourceArr = Array.isArray(cursor.source[name]) ? (cursor.source[name] as unknown[]) : [];
  const isBlocks = field.type === "blocks";

  return data.flatMap((item, index) => {
    if (!isObject(item)) return [];
    const fields = field.type === "blocks" ? resolveBlockFields(field, item) : field.fields;
    if (!fields) return [];

    const sourceItem = sourceArr[index];
    if (!isObject(sourceItem)) return [];
    return [
      {
        nodes: fields,
        cursor: { data: item, source: sourceItem },
        segments: [key(name), elementSegment(sourceItem, isBlocks, index)],
      },
    ];
  });
};

export const stepOf = (
  field: FieldLike,
  cursor: PayloadFieldsCursor
): Step<FieldLike, PayloadFieldsCursor> => {
  const structure = classifyField(field);

  switch (structure.kind) {
    case "presentational":
      return { kind: "skip" };

    case "transparent":
      return { kind: "children", items: [{ nodes: structure.fields, cursor, segments: [] }] };

    case "tabs":
      return {
        kind: "children",
        items: tabScopes(structure.field).flatMap((scope) =>
          scope.named
            ? intoObject(scope.tab.name, scope.tab.fields, cursor)
            : [{ nodes: scope.fields, cursor, segments: [] }]
        ),
      };

    case "group":
      return {
        kind: "children",
        items: intoObject(structure.name, structure.fields, cursor),
      };

    case "array":
    case "blocks":
      return { kind: "children", items: intoList(structure.field, structure.name, cursor) };

    case "leaf": {
      const { name } = structure;
      if (cursor.data[name] === undefined || cursor.data[name] === null) {
        return { kind: "skip" };
      }
      return {
        kind: "value",
        value: cursor.source[name],
        segments: [key(name)],
        slot: { holder: cursor.data, key: name },
      };
    }

    default: {
      const exhaustive: never = structure;
      throw new Error(`unhandled field structure: ${String(exhaustive)}`);
    }
  }
};
