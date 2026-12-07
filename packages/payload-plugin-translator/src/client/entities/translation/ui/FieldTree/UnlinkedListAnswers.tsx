"use client";

import type { TreeNode } from "../../../../../types/wire/DocumentTranslationState.js";
import InfoPopover from "../../../../shared/ui/InfoPopover/index.js";
import type { ListAnswer } from "../../model/DocumentEnqueue.types.js";
import { pickedIn } from "../../model/fieldSelection.js";
import { plural } from "../../../../shared/lib/text/plural.js";

import type { Hints, Picking } from "./FieldTree.types.js";
import styles from "./styles.module.scss";

const ANSWERS: readonly { answer: ListAnswer; label: string }[] = [
  { answer: "append", label: "Add beside" },
  { answer: "replace", label: "Replace the list" },
];

type UnlinkedListAnswersProps = {
  node: TreeNode;
  picking: Picking;
  hint: Hints;
};

export function UnlinkedListAnswers({ node, picking, hint }: UnlinkedListAnswersProps) {
  const list =
    node.kind === "leaf"
      ? undefined
      : picking.lists.unlinked.find(({ address }) => address === node.address);
  if (list === undefined) return null;
  const picked = pickedIn(node, picking.selection).length > 0;
  const answer = picking.lists.answers[list.address];
  return (
    <div className={styles.unlinked}>
      <span className={`${styles.muted} ${styles.note}`}>
        · {plural(list.targetRows, "block", "blocks")} without links
        <InfoPopover label="About blocks without links" content={hint.unlinked} />
      </span>
      {picked && (
        <span className={styles.answers} role="radiogroup" aria-label={`${node.label}: what to do`}>
          {ANSWERS.map(({ answer: option, label }) => (
            <label key={option} className={styles.answer}>
              <input
                type="radio"
                name={`answer-${node.address}`}
                aria-label={`${label} ${node.label}`}
                checked={answer === option}
                disabled={picking.disabled}
                onChange={() => picking.lists.onAnswer(node.address, option)}
              />
              {label}
            </label>
          ))}
        </span>
      )}
      {picked && answer !== undefined && (
        <span className={styles.muted}>{hint.answered(answer, list)}</span>
      )}
    </div>
  );
}
