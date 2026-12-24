"use client";

import type { TreeNode, UnlinkedList } from "../../../../../types/wire/DocumentTranslationState";
import { ChoiceGroup } from "../../../../shared/ui/ChoiceGroup/index";
import InfoPopover from "../../../../shared/ui/InfoPopover/index";
import type { ListAnswer } from "../../model/DocumentEnqueue.types";
import { pickedIn } from "../../model/fieldSelection";
import { ANSWER_LABEL, consequenceOf } from "../../model/unmatchedBlockWords";
import { BlockExample } from "../BlockExample/index";

import type { Hints, Picking } from "./FieldTree.types";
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
