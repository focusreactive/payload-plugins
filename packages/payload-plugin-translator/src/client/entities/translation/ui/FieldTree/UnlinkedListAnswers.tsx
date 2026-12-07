"use client";

import type { TreeNode, UnlinkedList } from "../../../../../types/wire/DocumentTranslationState.js";
import type { ListAnswer } from "../../model/DocumentEnqueue.types.js";
import { pickedIn } from "../../model/fieldSelection.js";

import type { Hints, Picking } from "./FieldTree.types.js";
import styles from "./styles.module.scss";

const ANSWERS: readonly { answer: ListAnswer; label: string }[] = [
  { answer: "append", label: "Add beside" },
  { answer: "replace", label: "Replace the list" },
];

type UnlinkedListAnswersProps = {
  node: TreeNode;
  list: UnlinkedList;
  picking: Picking;
  hint: Hints;
};

export function UnlinkedListAnswers({ node, list, picking, hint }: UnlinkedListAnswersProps) {
  if (pickedIn(node, picking.selection).length === 0) return null;
  const answer = picking.lists.answers[list.address];
  return (
    <div className={styles.unlinked}>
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
      {answer !== undefined && <span className={styles.muted}>{hint.answered(answer, list)}</span>}
    </div>
  );
}
