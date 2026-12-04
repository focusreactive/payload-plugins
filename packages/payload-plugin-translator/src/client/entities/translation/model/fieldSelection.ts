import type { LeafVerdict, TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";
import type { FieldSelection } from "./FieldSelection.types.js";

type CheckState = "checked" | "unchecked" | "mixed";

export function addressesOf(node: TreeNode): LeafAddress[] {
  if (node.kind === "leaf") return [node.address];
  return node.children.flatMap(addressesOf);
}

export function allAddresses(tree: readonly TreeNode[]): LeafAddress[] {
  return tree.flatMap(addressesOf);
}

const needsTranslation = (verdict: LeafVerdict | undefined): boolean => {
  return verdict !== undefined && verdict !== "current";
};

export function initialSelection(
  tree: readonly TreeNode[],
  verdicts: Readonly<Record<LeafAddress, LeafVerdict>>
): FieldSelection {
  return new Set(allAddresses(tree).filter((address) => needsTranslation(verdicts[address])));
}

export function pickedIn(node: TreeNode, selection: FieldSelection): LeafAddress[] {
  return addressesOf(node).filter((address) => selection.has(address));
}

export function checkStateOf(node: TreeNode, selection: FieldSelection): CheckState {
  const picked = pickedIn(node, selection).length;
  if (picked === 0) return "unchecked";
  return picked === addressesOf(node).length ? "checked" : "mixed";
}

export function toggleNode(node: TreeNode, selection: FieldSelection): FieldSelection {
  const addresses = addressesOf(node);
  const next = new Set(selection);
  if (checkStateOf(node, selection) === "checked") {
    for (const address of addresses) next.delete(address);
  } else {
    for (const address of addresses) next.add(address);
  }
  return next;
}

export function selectedInTreeOrder(
  tree: readonly TreeNode[],
  selection: FieldSelection
): LeafAddress[] {
  return allAddresses(tree).filter((address) => selection.has(address));
}

function nodeAt(tree: readonly TreeNode[], address: LeafAddress): TreeNode | undefined {
  for (const node of tree) {
    if (node.address === address) return node;
    if (node.kind === "leaf") continue;
    const found = nodeAt(node.children, address);
    if (found) return found;
  }
  return undefined;
}

type NodeAddresses = readonly LeafAddress[];

const leavesUnder = (tree: readonly TreeNode[], nodes: NodeAddresses): LeafAddress[] => {
  return nodes.flatMap((address) => {
    const node = nodeAt(tree, address);
    return node ? addressesOf(node) : [];
  });
};

/** The given nodes that have a picked leaf under them. */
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

/** Picking any leaf of a whole part picks all of its leaves, and of each whole part around it. */
export function withWholeParts(
  selection: FieldSelection,
  tree: readonly TreeNode[],
  wholes: WholeParts
): FieldSelection {
  const reached = reachedNodes(selection, tree, wholes);
  if (reached.length === 0) return selection;
  return new Set([...selection, ...leavesUnder(tree, reached)]);
}

/** The leaves a pick cannot leave out: those of a whole part it reaches. */
export function lockedAddresses(
  selection: FieldSelection,
  tree: readonly TreeNode[],
  wholes: WholeParts
): ReadonlySet<LeafAddress> {
  const reached = reachedNodes(selection, tree, wholes);
  return new Set(leavesUnder(tree, reached).filter((leaf) => selection.has(leaf)));
}

/** The label of the node at an address, or the address itself when no node sits there. */
export function labelAt(tree: readonly TreeNode[], address: LeafAddress): string {
  return nodeAt(tree, address)?.label ?? address;
}

function matching(node: TreeNode, query: string): TreeNode | null {
  if (node.label.toLowerCase().includes(query)) return node;
  if (node.kind === "leaf") return null;
  const children = node.children.flatMap((child) => matching(child, query) ?? []);
  return children.length > 0 ? { ...node, children } : null;
}

export function filterTree(tree: readonly TreeNode[], query: string): readonly TreeNode[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") return tree;
  return tree.flatMap((node) => matching(node, needle) ?? []);
}
