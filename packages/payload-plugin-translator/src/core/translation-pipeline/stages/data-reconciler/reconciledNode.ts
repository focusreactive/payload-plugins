import { ROW_LINK_FIELD } from "../../../domain/row-pairing/index.js";
import type { FieldWalker } from "../../../kernel/field-traversal/index.js";
import type { ListEntry, ReconcileCursor, RowOrigin } from "./DataReconciler.types.js";
import type { ReconciledNode } from "./ReconciledNode.types.js";

type Children = Parameters<FieldWalker<ReconcileCursor, ReconciledNode>["combine"]>[1];

export function listNode(entries: readonly ListEntry[], children: Children): ReconciledNode {
  const walked = new Map(children.map((child) => [child.key, child.out]));
  const value: unknown[] = [];
  const origin: unknown[] = [];
  entries.forEach((entry, index) => {
    const node = entry.kind === "walked" ? walked.get(index) : entry;
    if (node === undefined) return;
    value.push(node.value);
    origin.push(node.origin);
  });
  return { value, origin };
}

type ObjectNode = { value: Record<string, unknown>; origin: Record<string, unknown> };

export function objectNode(children: Children): ObjectNode {
  const value: Record<string, unknown> = {};
  const origin: Record<string, unknown> = {};
  for (const child of children) {
    value[child.key] = child.out.value;
    origin[child.key] = child.out.origin;
  }
  return { value, origin };
}

function stampRow(value: Record<string, unknown>, row: RowOrigin | null): void {
  if (row === null) return;
  if (row.kind === "shared") {
    if (row.sourceId != null) value.id = row.sourceId;
    return;
  }
  if (row.kind === "paired" && row.targetId != null) value.id = row.targetId;
  if (row.sourceId != null) value[ROW_LINK_FIELD] = String(row.sourceId);
}

export function stampElement(
  node: ObjectNode,
  isBlocks: boolean,
  cursor: ReconcileCursor
): ReconciledNode {
  const { value, origin } = node;
  if (isBlocks) {
    value.blockType = cursor.source.blockType;
    origin.blockType = cursor.source.blockType;
  }
  if (cursor.source.id != null) origin.id = cursor.source.id;
  stampRow(value, cursor.row);
  return node;
}
