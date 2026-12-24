"use client";

import styles from "./styles.module.scss";

export function LiveReadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <span role="alert" className={styles.error}>
      Couldn’t check for queued runs.{" "}
      <button type="button" className={styles.link} onClick={onRetry}>
        Try again
      </button>
    </span>
  );
}
