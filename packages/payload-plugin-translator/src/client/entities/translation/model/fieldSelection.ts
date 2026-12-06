import type { LeafVerdict, TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";
import type { FieldSelection } from "./FieldSelection.types.js";
import { addressesOf, allAddresses } from "./fieldTree.js";

type CheckState = "checked" | "unchecked" | "mixed";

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
