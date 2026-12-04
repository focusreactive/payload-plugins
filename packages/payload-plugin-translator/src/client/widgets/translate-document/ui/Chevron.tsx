"use client";

import styles from "./styles.module.scss";

type ChevronProps = { expandable: boolean; open: boolean; label: string; onToggle: () => void };

export function Chevron({ expandable, open, label, onToggle }: ChevronProps) {
  if (!expandable) return <span className={styles.chevron} />;
  return (
    <button
      type="button"
      className={styles.chevron}
      aria-expanded={open}
      aria-label={`${open ? "Hide" : "Show"} ${label} fields`}
      onClick={onToggle}
    >
      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true">
        <path d={open ? "M1 3l4 4 4-4" : "M3 1l4 4-4 4"} stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </button>
  );
}
