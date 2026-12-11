"use client";

import {
  ANSWER_LABEL,
  BlockExample,
  KEEP_LABEL,
  UnmatchedTag,
  type UnlinkedListsAnswer,
  batchConsequenceOf,
} from "../../../entities/translation/index.js";
import { ChoiceGroup } from "../../../shared/ui/ChoiceGroup/index.js";
import InfoPopover from "../../../shared/ui/InfoPopover/index.js";
import type { UnmatchedRead } from "../model/UnmatchedSummary.types.js";

import styles from "./styles.module.scss";

const HEADING = "Blocks that don't match the original";
const UNCHECKED = "Couldn't check which pages have such blocks";
const LEGEND = "What to do with blocks that don't match";

const CHOICES = [
  { value: "skip", label: KEEP_LABEL },
  { value: "append", label: ANSWER_LABEL.append },
  { value: "replace", label: ANSWER_LABEL.replace },
] as const;

type UnmatchedAnswersSectionProps = {
  name: string;
  unmatched: UnmatchedRead;
  checking: boolean;
  answer: UnlinkedListsAnswer;
  original: string;
  counted: (count: number) => string;
  onAnswer: (answer: UnlinkedListsAnswer) => void;
};

export function UnmatchedAnswersSection({
  name,
  unmatched,
  checking,
  answer,
  original,
  counted,
  onAnswer,
}: UnmatchedAnswersSectionProps) {
  if (checking) {
    return (
      <section className={styles.section}>
        <p role="status" className={styles.note}>
          Checking blocks…
        </p>
      </section>
    );
  }
  if (unmatched.state === "unread" || !unmatched.summary.asks) return null;
  const { documentsWithUnmatched, documentsRead, mostInOneDocument, unchecked } = unmatched.summary;
  return (
    <section className={styles.section}>
      <h3 className={`${styles.eyebrow} ${styles.eyebrowWithTag}`}>
        <span>{HEADING}</span>
        {documentsWithUnmatched > 0 && <UnmatchedTag blocks={mostInOneDocument} />}
      </h3>
      {unchecked && (
        <p role="status" className={styles.note}>
          {UNCHECKED}
        </p>
      )}
      <ChoiceGroup
        legend={LEGEND}
        name={name}
        choices={CHOICES}
        chosen={answer}
        disabled={false}
        onChange={onAnswer}
        consequence={
          <>
            {documentsWithUnmatched > 0 &&
              batchConsequenceOf(answer, {
                pages: documentsWithUnmatched,
                picked: documentsRead,
                original,
                counted,
              })}
            {answer !== "skip" && (
              <InfoPopover
                label="Example of the result"
                content={<BlockExample answer={answer} />}
              />
            )}
          </>
        }
      />
    </section>
  );
}
