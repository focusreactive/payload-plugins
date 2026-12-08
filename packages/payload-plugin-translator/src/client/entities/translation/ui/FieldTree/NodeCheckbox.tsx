"use client";

import type { ReactNode } from "react";

import type { TreeNode } from "../../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../../types/wire/primitives.js";
import { Checkbox } from "../../../../shared/ui/Checkbox/index.js";
import hit from "../../../../shared/ui/HitArea/styles.module.scss";
import { checkStateOf } from "../../model/fieldSelection.js";

import type { Picking } from "./FieldTree.types.js";
import styles from "./styles.module.scss";

type NodeCheckboxProps = {
  node: TreeNode;
  picking: Picking;
  name: ReactNode;
};

const insideAWhole = (node: TreeNode, takenWhole: ReadonlySet<LeafAddress>): boolean => {
  return [...takenWhole].some((whole) => node.address.startsWith(`${whole}.`));
};

export function NodeCheckbox({ node, picking, name }: NodeCheckboxProps) {
  const state = checkStateOf(node, picking.selection);
  const locked =
    node.kind === "leaf"
      ? picking.locked.has(node.address)
      : insideAWhole(node, picking.takenWhole);
  return (
    <label className={`${styles.label} ${hit.hitArea}`}>
      <Checkbox
        checked={state === "checked"}
        mixed={state === "mixed"}
        disabled={picking.disabled || locked}
        onChange={() => picking.onToggle(node)}
      />
      {name}
    </label>
  );
}
