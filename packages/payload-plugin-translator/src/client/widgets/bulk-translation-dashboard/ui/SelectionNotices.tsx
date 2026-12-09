"use client";

import styles from "./styles.module.scss";

type SelectionNoticesProps = {
  survivesReload: boolean;
  writeRefused: boolean;
  freezeLine: string | null;
  unreadableCount: number;
  onRetry: () => void;
};

export function SelectionNotices({
  survivesReload,
  writeRefused,
  freezeLine,
  unreadableCount,
  onRetry,
}: SelectionNoticesProps) {
  return (
    <>
      {!survivesReload && (
        <p className={styles.note}>The selection is kept only until this page reloads</p>
      )}
      {writeRefused && (
        <p role="alert" className={styles.problem}>
          The selection was not saved — this browser has no room left for it
        </p>
      )}
      {freezeLine !== null && (
        <p role="status" className={styles.note}>
          {freezeLine}
        </p>
      )}
      {unreadableCount > 0 && (
        <p role="alert" className={styles.problem}>
          Couldn’t read the translations of {unreadableCount} selected{" "}
          {unreadableCount === 1 ? "document" : "documents"}.{" "}
          <button type="button" className={styles.link} onClick={onRetry}>
            Try again
          </button>
        </p>
      )}
    </>
  );
}
