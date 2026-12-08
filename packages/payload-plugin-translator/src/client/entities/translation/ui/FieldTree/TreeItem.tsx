"use client";

import type { TreeNode } from "../../../../../types/wire/DocumentTranslationState.js";
import InfoPopover from "../../../../shared/ui/InfoPopover/index.js";
import { driftOf } from "../../model/drift.js";
import { pickedIn } from "../../model/fieldSelection.js";
import { addressesOf } from "../../model/fieldTree.js";
import { DriftTag } from "../DriftTag/index.js";
import { NotLinkedTag } from "../NotLinkedTag/index.js";
import { plural } from "../../../../shared/lib/text/plural.js";

import type { Hints, Picking } from "./FieldTree.types.js";
import { NodeCheckbox } from "./NodeCheckbox.js";
import styles from "./styles.module.scss";
import { UnlinkedListAnswers } from "./UnlinkedListAnswers.js";

type TreeItemProps = {
  node: TreeNode;
  hint: Hints;
  picking: Picking | null;
};

export function TreeItem({ node, hint, picking }: TreeItemProps) {
  if (node.kind === "leaf") {
    const drift = picking ? driftOf(picking.verdicts[node.address]) : null;
    const name = <span className={styles.name}>{node.label}</span>;
    return (
      <li className={styles.item}>
        {picking ? <NodeCheckbox node={node} picking={picking} name={name} /> : name}
        {drift && <DriftTag drift={drift} />}
        {!picking && node.required && <span className={styles.muted}>required</span>}
      </li>
    );
  }

  const total = addressesOf(node).length;
  const picked = picking ? pickedIn(node, picking.selection).length : 0;
  const unlinked = picking?.lists.unlinked.find(({ address }) => address === node.address);
  const name = <span className={`${styles.name} ${styles.strong}`}>{node.label}</span>;
  return (
    <li className={styles.group}>
      <div className={styles.item}>
        {picking ? <NodeCheckbox node={node} picking={picking} name={name} /> : name}
        {picking?.addedWhole.has(node.address) && (
          <span className={`${styles.muted} ${styles.note}`}>
            · added whole
            <InfoPopover label="About blocks added whole" content={hint.addedWhole} />
          </span>
        )}
        {unlinked && (
          <NotLinkedTag
            count={unlinked.targetRows}
            meaning={`${plural(unlinked.targetRows, "block", "blocks")} ${hint.unlinked}`}
          />
        )}
        {node.kind === "own-rows" && !unlinked && (
          <span className={`${styles.muted} ${styles.note}`}>
            · own {hint.localeLabel} blocks
            <InfoPopover label={`About ${hint.localeLabel}-only blocks`} content={hint.list} />
          </span>
        )}
        <span className={styles.count}>
          {picking ? `${picked} of ${total}` : plural(total, "field", "fields")}
        </span>
      </div>
      {picking && unlinked && (
        <UnlinkedListAnswers node={node} list={unlinked} picking={picking} hint={hint} />
      )}
      <ul className={styles.children}>
        {node.children.map((child, index) => (
          <TreeItem key={`${child.label}-${index}`} node={child} hint={hint} picking={picking} />
        ))}
      </ul>
    </li>
  );
}
