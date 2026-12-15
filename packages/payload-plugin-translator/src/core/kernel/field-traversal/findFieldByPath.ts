import { TranslatorBug } from "../../errors/index.js";
import { classifyField, resolveBlockFields, tabScopes } from "./kernel.js";
import type { FieldLike, FieldStructure, LeafField, TabsFieldLike } from "./types.js";
import { childData, deeper, intoRow, isIndexSegment } from "./pathWalk.js";
import type { OwnRowStep, Walk } from "./PathWalk.types.js";

/**
 * Where a path lands (see {@link findFieldByPath}).
 * `inside-blocks`: a `blocks` row on the path cannot be resolved — no data, no row at that index, an
 * unknown `blockType`, or no index after the field name.
 * `own-row-missing`: the data has no row at an index into a per-locale list.
 */
type FieldPathResult =
  | { status: "leaf"; field: LeafField; ownRows: readonly OwnRowStep[] }
  | { status: "container" }
  | { status: "inside-blocks" }
  | { status: "own-row-missing" }
  | { status: "not-found" };

type ListStructure = Extract<FieldStructure, { kind: "array" | "blocks" }>;

type PassToSibling = null;
type FieldAnswer = FieldPathResult | PassToSibling;

const unlessNotFound = (found: FieldPathResult): FieldAnswer => {
  return found.status === "not-found" ? null : found;
};

class FieldPathFinder {
  find(fields: FieldLike[], segments: string[], data: unknown, walk: Walk): FieldPathResult {
    const [head, ...rest] = segments;
    if (head === undefined) return { status: "not-found" };

    for (const field of fields) {
      const found = this.findInField(classifyField(field), [head, ...rest], data, walk);
      if (found) return found;
    }

    return { status: "not-found" };
  }

  private findInGroupOrTab(
    object: { fields: FieldLike[]; localized?: boolean },
    rest: string[],
    data: unknown,
    walk: Walk
  ): FieldPathResult {
    if (rest.length === 0) return { status: "container" };
    return this.find(
      object.fields,
      rest,
      data,
      deeper(walk, 1, walk.perLocale || object.localized === true)
    );
  }

  private findInList(
    structure: ListStructure,
    rest: string[],
    rows: { list: unknown; hasData: boolean },
    walk: Walk
  ): FieldPathResult {
    if (rest.length === 0) return { status: "container" };
    const isBlocks = structure.kind === "blocks";
    const [next, ...tail] = rest;
    if (!isIndexSegment(next)) {
      return isBlocks
        ? { status: "inside-blocks" }
        : this.find(structure.fields, rest, rows.list, deeper(walk, 1));
    }
    const item = childData(rows.list, next);
    const row = intoRow(
      walk,
      { localized: structure.field.localized, isBlocks },
      { hasData: rows.hasData, item }
    );
    if (row === "missing") return { status: "own-row-missing" };
    const fields = isBlocks ? resolveBlockFields(structure.field, item) : structure.fields;
    if (!fields) return { status: "inside-blocks" };
    return tail.length === 0 ? { status: "container" } : this.find(fields, tail, item, row);
  }

  private findInTabs(
    field: TabsFieldLike,
    segments: [string, ...string[]],
    data: unknown,
    walk: Walk
  ): FieldAnswer {
    const [head, ...rest] = segments;
    for (const scope of tabScopes(field)) {
      if (!scope.named) {
        const found = unlessNotFound(this.find(scope.fields, segments, data, walk));
        if (found) return found;
      } else if (scope.tab.name === head) {
        return this.findInGroupOrTab(scope.tab, rest, childData(data, head), walk);
      }
    }
    return null;
  }

  private findInField(
    structure: FieldStructure,
    segments: [string, ...string[]],
    data: unknown,
    walk: Walk
  ): FieldAnswer {
    const [head, ...rest] = segments;
    switch (structure.kind) {
      case "tabs":
        return this.findInTabs(structure.field, segments, data, walk);
      case "transparent":
        return unlessNotFound(this.find(structure.fields, segments, data, walk));
      case "presentational":
        return null;
      case "group":
        if (structure.name !== head) return null;
        return this.findInGroupOrTab(structure.field, rest, childData(data, head), walk);
      case "array":
      case "blocks": {
        if (structure.name !== head) return null;
        const rows = { list: childData(data, head), hasData: data !== undefined };
        return this.findInList(structure, rest, rows, walk);
      }
      case "leaf":
        if (structure.name !== head) return null;
        if (rest.length > 0) return { status: "not-found" };
        return { status: "leaf", field: structure.field, ownRows: walk.ownRows };
      default: {
        const exhaustive: never = structure;
        throw new TranslatorBug(`unhandled field structure: ${String(exhaustive)}`);
      }
    }
  }
}

/**
 * Follows a path of field names, row indices kept, through a schema; a `row`, `collapsible`, unnamed
 * `group` or unnamed tab takes no segment of its own.
 * Pass the document as `data` to resolve a `blocks` row by its `blockType` (without it: `inside-blocks`)
 * and to answer `own-row-missing` where a per-locale list has no row at the index.
 * @public
 */
export function findFieldByPath(
  fields: FieldLike[],
  segments: string[],
  data?: unknown
): FieldPathResult {
  return new FieldPathFinder().find(fields, segments, data, {
    next: 0,
    perLocale: false,
    ownRows: [],
  });
}
