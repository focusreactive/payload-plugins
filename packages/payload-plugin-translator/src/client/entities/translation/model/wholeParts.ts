import type { TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";
import type { FieldSelection } from "./FieldSelection.types.js";
import { addressesOf, nodeAt } from "./fieldTree.js";

type NodeAddresses = readonly LeafAddress[];

const leavesUnder = (tree: readonly TreeNode[], nodes: NodeAddresses): LeafAddress[] => {
  return nodes.flatMap((address) => {
    const node = nodeAt(tree, address);
    return node ? addressesOf(node) : [];
  });
};

export function reachedNodes(
  selection: FieldSelection,
  tree: readonly TreeNode[],
  nodes: NodeAddresses
): LeafAddress[] {
  return nodes.filter((address) => {
    return leavesUnder(tree, [address]).some((leaf) => selection.has(leaf));
  });
}

type WholeParts = NodeAddresses;

export function withWholeParts(
  selection: FieldSelection,
  tree: readonly TreeNode[],
  wholes: WholeParts
): FieldSelection {
  const reached = reachedNodes(selection, tree, wholes);
  if (reached.length === 0) return selection;
  return new Set([...selection, ...leavesUnder(tree, reached)]);
}

export function lockedAddresses(
  selection: FieldSelection,
  tree: readonly TreeNode[],
  wholes: WholeParts
): ReadonlySet<LeafAddress> {
  return new Set(leavesUnder(tree, reachedNodes(selection, tree, wholes)));
}
