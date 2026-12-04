import {
  type IdPath,
  type PathSegment,
  elementSegment,
  makeIdPath,
} from "../../../domain/content-projection/idPath.js";
import { type RowPairing, pairRows } from "../../../domain/row-pairing/index.js";
import {
  type ArrayFieldLike,
  type BlocksFieldLike,
  type ChildCursor,
  resolveBlockFields,
} from "../../../kernel/field-traversal/index.js";
import { asObject } from "../../../kernel/utils/asObject.js";
import { isObject } from "../../../kernel/utils/isObject.js";
import type { ListEntry, ReconcileCursor, RowOrigin } from "./DataReconciler.types.js";

type SourceIndex = number;

type TargetIndex = number;

type SourcePairs = RowPairing["targetOfSource"];

type Placement = {
  after: Map<TargetIndex, SourceIndex[]>;
  before: Map<TargetIndex, SourceIndex[]>;
  atEnd: SourceIndex[];
};

const appendAt = (
  map: Map<TargetIndex, SourceIndex[]>,
  anchor: TargetIndex,
  index: SourceIndex
) => {
  return map.set(anchor, [...(map.get(anchor) ?? []), index]);
};

const nearestPair = (pairs: SourcePairs, from: SourceIndex, step: 1 | -1): TargetIndex | null => {
  for (let index = from + step; index >= 0 && index < pairs.length; index += step) {
    const pair = pairs[index];
    if (pair !== null && pair !== undefined) return pair;
  }
  return null;
};

const placeInsertions = (
  sourceRows: readonly unknown[],
  pairs: SourcePairs,
  shouldInsert: (item: unknown, index: SourceIndex) => boolean
): Placement => {
  const placement: Placement = { after: new Map(), before: new Map(), atEnd: [] };
  sourceRows.forEach((item, index) => {
    if (pairs[index] !== null || !shouldInsert(item, index)) return;
    const preceding = nearestPair(pairs, index, -1);
    if (preceding !== null) return appendAt(placement.after, preceding, index);
    const following = nearestPair(pairs, index, 1);
    if (following !== null) return appendAt(placement.before, following, index);
    placement.atEnd.push(index);
  });
  return placement;
};

export class ListPlan {
  readonly entries: ListEntry[] = [];
  readonly children: ChildCursor<ReconcileCursor>[] = [];
  readonly source: readonly unknown[];
  readonly target: readonly unknown[];
  readonly address: IdPath;
  private readonly path: readonly PathSegment[];
  private readonly field: ArrayFieldLike | BlocksFieldLike;
  private readonly parent: ReconcileCursor;

  constructor(
    field: ArrayFieldLike | BlocksFieldLike,
    parent: ReconcileCursor,
    source: readonly unknown[]
  ) {
    const target = parent.target[field.name];
    this.field = field;
    this.parent = parent;
    this.source = source;
    this.target = Array.isArray(target) ? target : [];
    const path: PathSegment[] = [...parent.path, { kind: "key", name: field.name }];
    this.path = path;
    this.address = makeIdPath(path);
  }

  private get isBlocks(): boolean {
    return this.field.type === "blocks";
  }

  private fieldsOf(item: Record<string, unknown>) {
    return this.field.type === "blocks" ? resolveBlockFields(this.field, item) : this.field.fields;
  }

  isAddable(item: unknown): item is Record<string, unknown> {
    return isObject(item) && this.fieldsOf(item) !== null;
  }

  rowAddress(item: Record<string, unknown>, index: SourceIndex): IdPath {
    return makeIdPath(this.rowPath(item, index));
  }

  private rowPath(item: Record<string, unknown>, index: SourceIndex): PathSegment[] {
    return [...this.path, elementSegment(item, this.isBlocks, index)];
  }

  private walk(
    source: Record<string, unknown>,
    target: Record<string, unknown>,
    index: SourceIndex,
    row: RowOrigin
  ): boolean {
    const fields = this.fieldsOf(source);
    if (!fields) return false;
    this.children.push({
      cursor: {
        source,
        target,
        sharedRow: row.kind === "shared",
        path: this.rowPath(source, index),
        insideInsertedRow: this.parent.insideInsertedRow || row.kind === "inserted",
        row,
        entriesByListField: new Map(),
      },
      fields,
      key: this.entries.length,
    });
    this.entries.push({ kind: "walked" });
    return true;
  }

  private keep(value: unknown, origin: unknown): void {
    this.entries.push({ kind: "kept", value, origin });
  }

  private insert(item: Record<string, unknown>, index: SourceIndex): void {
    this.walk(item, {}, index, { kind: "inserted", sourceId: item.id });
  }

  private pair(
    item: Record<string, unknown>,
    target: Record<string, unknown>,
    index: SourceIndex
  ): boolean {
    return this.walk(item, target, index, {
      kind: "paired",
      targetId: target.id,
      sourceId: item.id,
    });
  }

  private pairByLink(): RowPairing {
    return pairRows(this.source, this.target, { by: "link", isBlocks: this.isBlocks });
  }

  shared(): void {
    const pairing = pairRows(this.source, this.target, { by: "id", isBlocks: this.isBlocks });
    this.source.forEach((item, index) => {
      const pair = pairing.targetOfSource[index];
      const target = pair === null || pair === undefined ? {} : asObject(this.target[pair]);
      if (isObject(item) && this.walk(item, target, index, { kind: "shared", sourceId: item.id }))
        return;
      this.keep(item, item);
    });
  }

  mirror(): void {
    const pairing = this.pairByLink();
    this.source.forEach((item, index) => {
      if (!this.isAddable(item)) return;
      const pair = pairing.targetOfSource[index];
      if (pair === null || pair === undefined) this.insert(item, index);
      else this.pair(item, asObject(this.target[pair]), index);
    });
  }

  patch(shouldInsert: (item: unknown, index: SourceIndex) => boolean): void {
    const pairing = this.pairByLink();
    const placement = placeInsertions(this.source, pairing.targetOfSource, shouldInsert);
    const insertAll = (indexes: readonly SourceIndex[] | undefined) => {
      for (const index of indexes ?? []) this.insert(asObject(this.source[index]), index);
    };
    this.target.forEach((row, targetIndex) => {
      insertAll(placement.before.get(targetIndex));
      const pair = pairing.targets[targetIndex];
      const item = pair?.kind === "paired" ? this.source[pair.source] : undefined;
      const walked =
        pair?.kind === "paired" &&
        isObject(item) &&
        isObject(row) &&
        this.pair(item, row, pair.source);
      if (!walked) this.keep(row, null);
      insertAll(placement.after.get(targetIndex));
    });
    insertAll(placement.atEnd);
  }
}
