"use client";

import type { TreeNode, UnlinkedList } from "../../../../../types/wire/DocumentTranslationState.js";
import { ChoiceGroup } from "../../../../shared/ui/ChoiceGroup/index.js";
import InfoPopover from "../../../../shared/ui/InfoPopover/index.js";
import type { ListAnswer } from "../../model/DocumentEnqueue.types.js";
import { pickedIn } from "../../model/fieldSelection.js";
import { ANSWER_LABEL, consequenceOf } from "../../model/unmatchedBlockWords.js";
import { BlockExample } from "../BlockExample/index.js";

import type { Hints, Picking } from "./FieldTree.types.js";
import styles from "./styles.module.scss";

const ANSWERS: readonly ListAnswer[] = ["append", "replace"];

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
      <ChoiceGroup
        legend={`${node.label}: what to do with blocks that don't match`}
        name={`answer-${node.address}`}
        choices={ANSWERS.map((value) => ({ value, label: ANSWER_LABEL[value] }))}
        chosen={answer}
        disabled={picking.disabled}
        onChange={(value) => picking.lists.onAnswer(node.address, value)}
        consequence={
          answer && (
            <>
              {consequenceOf(answer, list, hint.sourceLabel)}
              <InfoPopover
                label="Example of the result"
                content={<BlockExample answer={answer} />}
              />
            </>
          )
        }
      />
    </div>
  );
}
