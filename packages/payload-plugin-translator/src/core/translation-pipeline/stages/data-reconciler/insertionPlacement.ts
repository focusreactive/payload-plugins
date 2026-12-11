import type { RowPairing } from "../../../domain/row-pairing/index.js";
import type { Placement, SourceIndex, TargetIndex } from "./InsertionPlacement.types.js";

type SourcePairs = RowPairing["targetOfSource"];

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

export const placeInsertions = (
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
