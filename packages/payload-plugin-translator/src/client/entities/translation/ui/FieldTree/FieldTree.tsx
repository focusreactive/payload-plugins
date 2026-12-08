"use client";

import type { TreeNode } from "../../../../../types/wire/DocumentTranslationState.js";
import type { TreeMode } from "../../model/localeRow.js";
import { plural } from "../../../../shared/lib/text/plural.js";
import hit from "../../../../shared/ui/HitArea/styles.module.scss";

import type { Hints, Picking } from "./FieldTree.types.js";
import styles from "./styles.module.scss";
import { TreeItem } from "./TreeItem.js";

type FieldTreeProps = {
  tree: readonly TreeNode[];
  excluded: readonly string[];
  localeLabel: string;
  sourceLabel: string;
} & ({ mode: Extract<TreeMode, "whole"> } | { mode: Extract<TreeMode, "pick">; picking: Picking });

export function FieldTree(props: FieldTreeProps) {
  const picking = props.mode === "pick" ? props.picking : null;
  const hint: Hints = {
    localeLabel: props.localeLabel,
    list: `Translating updates and adds blocks here, and keeps the ones only ${props.localeLabel} has.`,
    addedWhole: `Not in ${props.localeLabel} yet — it will be added with all fields translated.`,
    sourceLabel: props.sourceLabel,
  };
  return (
    <div className={picking ? `${styles.tree} ${styles.picking}` : styles.tree}>
      <ul className={styles.list}>
        {props.tree.map((node, index) => (
          <TreeItem key={`${node.label}-${index}`} node={node} hint={hint} picking={picking} />
        ))}
      </ul>
      {props.excluded.length > 0 && (
        <details className={styles.excluded}>
          <summary className={hit.hitArea}>
            {plural(props.excluded.length, "field", "fields")} excluded from translation
          </summary>
          <ul className={styles.list}>
            {props.excluded.map((label) => (
              <li key={label} className={`${styles.item} ${styles.muted}`}>
                {label}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
