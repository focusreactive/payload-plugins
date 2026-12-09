import type { LeafVerdict, TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../types/wire/primitives.js";
import type { CheckState, FieldSelection } from "./FieldSelection.types.js";
import { addressesOf, allAddresses } from "./fieldTree.js";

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

export function checkStateOfCounts(picked: number, total: number): CheckState {
  if (picked === 0) return "unchecked";
  return picked === total ? "checked" : "mixed";
}

export function checkStateOf(node: TreeNode, selection: FieldSelection): CheckState {
  return checkStateOfCounts(pickedIn(node, selection).length, addressesOf(node).length);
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
