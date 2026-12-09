"use client";

import Button from "../../../shared/ui/Button/index.js";
import type { CancelViewWords } from "./CancelViewWords.types.js";
import { ViewCountError } from "./ViewCountError.js";

import styles from "./styles.module.scss";

type TakeTheViewProps = {
  words: CancelViewWords;
  count: number | undefined;
  isError: boolean;
  refusal: string | null;
  onRetry: () => void;
  onContinue: () => void;
};

export function TakeTheView({
  words,
  count,
  isError,
  refusal,
  onRetry,
  onContinue,
}: TakeTheViewProps) {
  if (isError) return <ViewCountError onRetry={onRetry} />;
  if (refusal) {
    return (
      <p role="alert" className={styles.text}>
        {refusal}
      </p>
    );
  }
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
