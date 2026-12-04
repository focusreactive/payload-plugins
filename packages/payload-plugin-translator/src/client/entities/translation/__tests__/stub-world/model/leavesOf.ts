import type { LeafAddress } from "../../../../../../types/wire/primitives.js";
import type { TreeNode } from "../../../../../../types/wire/DocumentTranslationState.js";

export function leavesOf(tree: readonly TreeNode[]): LeafAddress[] {
  return tree.flatMap((node) => {
    if (node.kind === "leaf") return [node.address];
    return leavesOf(node.children);
  });
}
