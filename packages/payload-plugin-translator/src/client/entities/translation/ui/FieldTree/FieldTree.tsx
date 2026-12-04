"use client";

import type { TreeNode, UnlinkedList } from "../../../../../types/wire/DocumentTranslationState.js";
import InfoPopover from "../../../../shared/ui/InfoPopover/index.js";
import type { ListAnswer } from "../../model/DocumentEnqueue.types.js";
import { driftOf } from "../../model/drift.js";
import type { TreeMode } from "../../model/localeRow.js";
import { DriftLegend } from "../DriftTag/index.js";

import { blocks, fieldCount } from "./counts.js";
import type { Hints, Picking } from "./FieldTree.types.js";
import styles from "./styles.module.scss";
import { TreeItem } from "./TreeItem.js";

type FieldTreeProps = {
  tree: readonly TreeNode[];
  excluded: readonly string[];
  localeLabel: string;
  sourceLabel: string;
} & ({ mode: Extract<TreeMode, "whole"> } | { mode: Extract<TreeMode, "pick">; picking: Picking });

function answeredHint(
  answer: ListAnswer,
  { sourceRows, targetRows }: UnlinkedList,
  sourceLabel: string
): string {
  const original = `${sourceRows} ${sourceLabel} ${sourceRows === 1 ? "block" : "blocks"}`;
  if (answer === "append") {
    return `${original} ${sourceRows === 1 ? "is" : "are"} added after these ${targetRows}.`;
  }
  const these = targetRows === 1 ? "This block is" : `These ${blocks(targetRows)} are`;
  return `${these} replaced by ${original}.`;
}

/** The saved document's translatable fields, as one locale's run would take them. */
export function FieldTree(props: FieldTreeProps) {
  const picking = props.mode === "pick" ? props.picking : null;
  const hint: Hints = {
    localeLabel: props.localeLabel,
    list: `${props.localeLabel} has its own blocks here. Translating updates translated blocks, adds missing ones and keeps ${props.localeLabel}-only blocks.`,
    addedWhole: `Not in ${props.localeLabel} yet — it will be added with all fields translated.`,
    unlinked: `These ${props.localeLabel} blocks aren't linked to the ${props.sourceLabel} ones. Add beside: ${props.sourceLabel} blocks are added after them. Replace the list: they are replaced by the ${props.sourceLabel} blocks.`,
    answered: (answer, list) => answeredHint(answer, list, props.sourceLabel),
  };
  const tagged =
    picking !== null &&
    Object.values(picking.verdicts).some((verdict) => driftOf(verdict) !== null);
  return (
    <div className={styles.tree}>
      {tagged && (
        <p className={styles.legend}>
          Why fields are tagged
          <InfoPopover label="What the tags mean" content={<DriftLegend />} />
        </p>
      )}
      <ul className={styles.list}>
        {props.tree.map((node, index) => (
          <TreeItem key={`${node.label}-${index}`} node={node} hint={hint} picking={picking} />
        ))}
      </ul>
      {props.excluded.length > 0 && (
        <details className={styles.excluded}>
          <summary>{fieldCount(props.excluded.length)} excluded from translation</summary>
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
