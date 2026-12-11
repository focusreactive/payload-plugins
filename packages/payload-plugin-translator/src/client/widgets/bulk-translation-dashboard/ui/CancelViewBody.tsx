"use client";

import { useSelection } from "@payloadcms/ui";
import { SelectAllStatus } from "@payloadcms/ui/providers/Selection";

import Button from "../../../shared/ui/Button/index.js";
import IconButton from "../../../shared/ui/IconButton/index.js";
import type { CancelViewWords } from "./CancelViewWords.types.js";
import { TakeTheView } from "./TakeTheView.js";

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
  const everyRowTicked = useSelection().selectAll === SelectAllStatus.AllAvailable;
  return (
    <>
      <header className={styles.head}>
        <h2 id={headingId} className={styles.heading}>
          {view.words.heading}
        </h2>
        <IconButton icon="close" aria-label="Close panel" onClick={onClose} />
      </header>
      <div className={styles.body}>
        <p className={styles.lead}>
          {everyRowTicked
            ? "Every row is ticked, across all pages."
            : "Nothing is ticked in the list. Two ways on:"}
        </p>
        <section className={styles.way}>
          <h3 className={styles.wayTitle}>{view.words.wayTitle}</h3>
          <TakeTheView {...view} />
        </section>
        {!everyRowTicked && (
          <section className={styles.way}>
            <h3 className={styles.wayTitle}>Pick them in the list</h3>
            <p className={styles.text}>
              Tick the rows behind this panel; the button above the table counts them as you go.
            </p>
            <Button type="button" $variant="outlined" onClick={onClose}>
              Back to the list
            </Button>
          </section>
        )}
      </div>
    </>
  );
}
