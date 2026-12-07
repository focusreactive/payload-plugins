"use client";

import type { UnlinkedListsAnswer } from "../../../entities/translation/index.js";
import InfoPopover from "../../../shared/ui/InfoPopover/index.js";

import styles from "./styles.module.scss";

const UNLINKED_HINT =
  "A list whose blocks in a locale were not translated from the original — written there by hand, or translated before links were kept.";

const UNLINKED_ANSWERS: readonly { answer: UnlinkedListsAnswer; label: string }[] = [
  { answer: "skip", label: "Skip them" },
  { answer: "append", label: "Add the original's blocks beside them" },
  { answer: "rebuild", label: "Rebuild them from the source locale" },
];

type UnlinkedSectionProps = {
  name: string;
  answer: UnlinkedListsAnswer;
  onAnswer: (answer: UnlinkedListsAnswer) => void;
};

export function UnlinkedSection({ name, answer: chosen, onAnswer }: UnlinkedSectionProps) {
  return (
    <section className={styles.section}>
      <h3 className={styles.eyebrow}>
        Documents whose blocks have no links
        <InfoPopover label="About blocks without links" content={UNLINKED_HINT} />
      </h3>
      <div className={styles.picks}>
        {UNLINKED_ANSWERS.map(({ answer, label }) => (
          <label key={answer} className={styles.pick}>
            <input
              type="radio"
              name={name}
              checked={chosen === answer}
              onChange={() => onAnswer(answer)}
            />
            {label}
          </label>
        ))}
      </div>
    </section>
  );
}
