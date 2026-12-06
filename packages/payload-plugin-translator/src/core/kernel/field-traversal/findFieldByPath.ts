import { TranslatorBug } from "../../errors/index.js";
import { classifyField, resolveBlockFields, tabScopes } from "./kernel.js";
import type { FieldLike, FieldStructure, LeafField, TabsFieldLike } from "./types.js";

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

type SegmentPosition = number;

/**
 * An index into a list whose rows are the locale's own — `localized`, or under a localized ancestor —
 * so the same index names a different row in each locale.
 */
type OwnRowStep = { at: SegmentPosition; isBlocks: boolean };

type Walk = { next: SegmentPosition; perLocale: boolean; ownRows: readonly OwnRowStep[] };

const isIndexSegment = (segment: string): boolean => {
  return segment !== "" && [...segment].every((char) => char >= "0" && char <= "9");
};

const childData = (data: unknown, key: string): unknown => {
  return data != null && typeof data === "object"
    ? (data as Record<string, unknown>)[key]
    : undefined;
};

const deeper = (walk: Walk, by: number, perLocale = walk.perLocale): Walk => {
  return {
    ...walk,
    next: walk.next + by,
    perLocale,
  };
};

type ListKind = { localized: boolean | undefined; isBlocks: boolean };

function intoRow(
  walk: Walk,
  list: ListKind,
  row: { hasData: boolean; item: unknown }
): Walk | "missing" {
  const perLocale = walk.perLocale || list.localized === true;
  if (!perLocale) return deeper(walk, 2);
  if (row.hasData && row.item === undefined) return "missing";
  const step: OwnRowStep = { at: walk.next + 1, isBlocks: list.isBlocks };
  return { next: walk.next + 2, perLocale, ownRows: [...walk.ownRows, step] };
}

function find(fields: FieldLike[], segments: string[], data: unknown, walk: Walk): FieldPathResult {
  const [head, ...rest] = segments;
  if (head === undefined) return { status: "not-found" };

  for (const field of fields) {
    const found = findInField(classifyField(field), [head, ...rest], data, walk);
    if (found) return found;
  }

  return { status: "not-found" };
}

function findInGroupOrTab(
  object: { fields: FieldLike[]; localized?: boolean },
  rest: string[],
  data: unknown,
  walk: Walk
): FieldPathResult {
  if (rest.length === 0) return { status: "container" };
  return find(
    object.fields,
    rest,
    data,
    deeper(walk, 1, walk.perLocale || object.localized === true)
  );
}

type ListStructure = Extract<FieldStructure, { kind: "array" | "blocks" }>;

function findInList(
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
      : find(structure.fields, rest, rows.list, deeper(walk, 1));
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
  return tail.length === 0 ? { status: "container" } : find(fields, tail, item, row);
}

type PassToSibling = null;
type FieldAnswer = FieldPathResult | PassToSibling;

const unlessNotFound = (found: FieldPathResult): FieldAnswer => {
  return found.status === "not-found" ? null : found;
};

function findInTabs(
  field: TabsFieldLike,
  segments: [string, ...string[]],
  data: unknown,
  walk: Walk
): FieldAnswer {
  const [head, ...rest] = segments;
  for (const scope of tabScopes(field)) {
    if (!scope.named) {
      const found = unlessNotFound(find(scope.fields, segments, data, walk));
      if (found) return found;
    } else if (scope.tab.name === head) {
      return findInGroupOrTab(scope.tab, rest, childData(data, head), walk);
    }
  }
  return null;
}

function findInField(
  structure: FieldStructure,
  segments: [string, ...string[]],
  data: unknown,
  walk: Walk
): FieldAnswer {
  const [head, ...rest] = segments;
  switch (structure.kind) {
    case "tabs":
      return findInTabs(structure.field, segments, data, walk);
    case "transparent":
      return unlessNotFound(find(structure.fields, segments, data, walk));
    case "presentational":
      return null;
    case "group":
      if (structure.name !== head) return null;
      return findInGroupOrTab(structure.field, rest, childData(data, head), walk);
    case "array":
    case "blocks": {
      if (structure.name !== head) return null;
      const rows = { list: childData(data, head), hasData: data !== undefined };
      return findInList(structure, rest, rows, walk);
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
  return find(fields, segments, data, { next: 0, perLocale: false, ownRows: [] });
}
