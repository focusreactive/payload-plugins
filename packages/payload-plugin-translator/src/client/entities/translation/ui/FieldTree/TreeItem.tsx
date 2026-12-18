"use client";

import type { TreeNode } from "../../../../../types/wire/DocumentTranslationState";
import InfoPopover from "../../../../shared/ui/InfoPopover/index";
import { driftOf } from "../../model/drift";
import { pickedIn } from "../../model/fieldSelection";
import { addressesOf } from "../../model/fieldTree";
import { DriftTag } from "../DriftTag/index";
import { UnmatchedTag } from "../UnmatchedTag/index";
import { plural } from "../../../../shared/lib/text/plural";

import type { Hints, Picking } from "./FieldTree.types";
import { NodeCheckbox } from "./NodeCheckbox";
import styles from "./styles.module.scss";
import { UnlinkedListAnswers } from "./UnlinkedListAnswers";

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
            added whole
            <InfoPopover label="About blocks added whole" content={hint.addedWhole} />
          </span>
        )}
        {unlinked && <UnmatchedTag blocks={unlinked.targetRows} />}
        {node.kind === "own-rows" && !unlinked && (
          <span className={`${styles.muted} ${styles.note}`}>
            own {hint.localeLabel} blocks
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
