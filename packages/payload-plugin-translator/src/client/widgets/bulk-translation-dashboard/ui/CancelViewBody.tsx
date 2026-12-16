"use client";

import IconButton from "../../../shared/ui/IconButton/index";
import type { CancelViewWords } from "./CancelViewWords.types";
import { TakeTheView } from "./TakeTheView";

import styles from "./styles.module.scss";

type CancelViewBodyProps = {
  headingId: string;
  words: CancelViewWords;
  count: number | undefined;
  isError: boolean;
  refusal: string | null;
  onRetry: () => void;
  onContinue: () => void;
  onClose: () => void;
};

export function CancelViewBody({ headingId, onClose, ...view }: CancelViewBodyProps) {
  return (
    <>
      <header className={styles.head}>
        <h2 id={headingId} className={styles.heading}>
          {view.words.heading}
        </h2>
        <IconButton icon="close" aria-label="Close panel" onClick={onClose} />
      </header>
      <div className={styles.body}>
        <section className={styles.way}>
          <h3 className={styles.wayTitle}>{view.words.wayTitle}</h3>
          <TakeTheView {...view} />
        </section>
      </div>
    </>
  );
}
