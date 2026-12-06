import type { TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";

export function addressesOf(node: TreeNode): LeafAddress[] {
  if (node.kind === "leaf") return [node.address];
  return node.children.flatMap(addressesOf);
}

export function allAddresses(tree: readonly TreeNode[]): LeafAddress[] {
  return tree.flatMap(addressesOf);
}

export function nodeAt(tree: readonly TreeNode[], address: LeafAddress): TreeNode | undefined {
  for (const node of tree) {
    if (node.address === address) return node;
    if (node.kind === "leaf") continue;
    const found = nodeAt(node.children, address);
    if (found) return found;
  }
  return undefined;
}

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
