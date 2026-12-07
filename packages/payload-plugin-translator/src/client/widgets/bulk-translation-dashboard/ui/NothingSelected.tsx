"use client";

import { useSelection } from "@payloadcms/ui";
import { SelectAllStatus } from "@payloadcms/ui/providers/Selection";

import { CloseIcon } from "../../../shared/lib/assets/icons/CloseIcon.js";
import Button from "../../../shared/ui/Button/index.js";
import type { NothingSelectedWords } from "./NothingSelected.types.js";

import styles from "./styles.module.scss";

type NothingSelectedProps = {
  headingId: string;
  words: NothingSelectedWords;
  count: number | undefined;
  isError: boolean;
  onRetry: () => void;
  onContinue: () => void;
  onClose: () => void;
};

export function ViewCountError({ onRetry }: Pick<NothingSelectedProps, "onRetry">) {
  return (
    <p role="alert" className={styles.text}>
      Couldn’t count the documents this view shows.{" "}
      <button type="button" className={styles.link} onClick={onRetry}>
        Try again
      </button>
    </p>
  );
}

function TakeTheView({
  words,
  count,
  isError,
  onRetry,
  onContinue,
}: Omit<NothingSelectedProps, "headingId" | "onClose">) {
  if (isError) return <ViewCountError onRetry={onRetry} />;
  return (
    <>
      <p className={styles.text}>
        {words.countLabel(count)} — the current search and filters, not the whole collection.{" "}
        {words.note}
      </p>
      <Button type="button" $variant="filled" disabled={!count} onClick={onContinue}>
        {words.confirmLabel(count ?? 0)}
      </Button>
    </>
  );
}

/**
 * Opens with no row ticked, and also with every row ticked across pages.
 */
export function NothingSelected({ headingId, onClose, ...view }: NothingSelectedProps) {
  const everyRowTicked = useSelection().selectAll === SelectAllStatus.AllAvailable;
  return (
    <>
      <header className={styles.head}>
        <h2 id={headingId} className={styles.heading}>
          {view.words.heading}
        </h2>
        <button type="button" className={styles.close} aria-label="Close panel" onClick={onClose}>
          <CloseIcon />
        </button>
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
