"use client";

import type { TreeNode } from "../../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../../types/wire/primitives.js";
import { Checkbox } from "../../../../shared/ui/Checkbox/index.js";
import { checkStateOf } from "../../model/fieldSelection.js";

import type { Picking } from "./FieldTree.types.js";

type NodeCheckboxProps = {
  node: TreeNode;
  picking: Picking;
  label: string;
};

const insideAWhole = (node: TreeNode, takenWhole: ReadonlySet<LeafAddress>): boolean => {
  return [...takenWhole].some((whole) => node.address.startsWith(`${whole}.`));
};

export function NodeCheckbox({ node, picking, label }: NodeCheckboxProps) {
  const state = checkStateOf(node, picking.selection);
  const locked =
    node.kind === "leaf"
      ? picking.locked.has(node.address)
      : insideAWhole(node, picking.takenWhole);
  return (
    <Checkbox
      aria-label={label}
      checked={state === "checked"}
      mixed={state === "mixed"}
      disabled={picking.disabled || locked}
      onChange={() => picking.onToggle(node)}
    />
  );
}
