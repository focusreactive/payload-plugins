import type { LeafAddress } from "../../../../../../types/wire/primitives";
import type { TreeNode } from "../../../../../../types/wire/DocumentTranslationState";

export function leavesOf(tree: readonly TreeNode[]): LeafAddress[] {
  return tree.flatMap((node) => {
    if (node.kind === "leaf") return [node.address];
    return leavesOf(node.children);
  });
}
