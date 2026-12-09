"use client";

import styles from "./styles.module.scss";

export function ViewCountError({ onRetry }: { onRetry: () => void }) {
  return (
    <p role="alert" className={styles.text}>
      Couldn’t count the documents this view shows.{" "}
      <button type="button" className={styles.link} onClick={onRetry}>
        Try again
      </button>
    </p>
  );
}
