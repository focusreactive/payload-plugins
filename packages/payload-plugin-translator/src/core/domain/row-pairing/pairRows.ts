import { isObject } from "../../kernel/utils/isObject.js";
import type { PairBy, RowIndex, RowPairing, TargetRowAnswer } from "./RowPairing.types.js";
import { linkOf } from "./rowLink.js";

const idOf = (row: unknown): string | null => {
  return isObject(row) && row.id !== undefined && row.id !== null ? String(row.id) : null;
};

export function pairRows(
  source: readonly unknown[],
  target: readonly unknown[],
  how: { by: PairBy; isBlocks: boolean }
): RowPairing {
  const sourceIndex = new Map<string, number>();
  source.forEach((row, index) => {
    const id = idOf(row);
    if (id !== null && !sourceIndex.has(id)) sourceIndex.set(id, index);
  });

  const targetOfSource: (RowIndex | null)[] = source.map(() => null);
  const targets = target.map((row, targetIndex): TargetRowAnswer => {
    const claim = how.by === "link" ? linkOf(row) : idOf(row);
    if (claim === null) return { kind: "alone", because: "no-link" };

    const index = sourceIndex.get(claim);
    if (index === undefined) return { kind: "alone", because: "dangling" };

    const sourceRow = source[index];
    if (
      how.isBlocks &&
      isObject(row) &&
      isObject(sourceRow) &&
      row.blockType !== sourceRow.blockType
    ) {
      return { kind: "alone", because: "type-differs" };
    }
    if (targetOfSource[index] !== null) return { kind: "alone", because: "claimed" };

    targetOfSource[index] = targetIndex;
    return { kind: "paired", source: index };
  });

  return { targets, targetOfSource };
}
