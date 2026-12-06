"use client";

import type { TreeNode } from "../../../../../types/wire/DocumentTranslationState.js";
import { Checkbox } from "../../../../shared/ui/Checkbox/index.js";
import { checkStateOf } from "../../model/fieldSelection.js";

import type { Picking } from "./FieldTree.types.js";

type NodeCheckboxProps = {
  node: TreeNode;
  picking: Picking;
  label: string;
};

export function NodeCheckbox({ node, picking, label }: NodeCheckboxProps) {
  const state = checkStateOf(node, picking.selection);
  return (
    <Checkbox
      aria-label={label}
      checked={state === "checked"}
      ref={(box) => {
        if (box) box.indeterminate = state === "mixed";
      }}
      disabled={picking.disabled || (node.kind === "leaf" && picking.locked.has(node.address))}
      onChange={() => picking.onToggle(node)}
    />
  );
}
