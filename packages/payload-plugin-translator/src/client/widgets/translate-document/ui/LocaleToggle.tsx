"use client";

import styles from "./styles.module.scss";

type LocaleToggleProps = {
  expandable: boolean;
  open: boolean;
  label: string;
  onToggle: () => void;
};

export function LocaleToggle({ expandable, open, label, onToggle }: LocaleToggleProps) {
  const name = (
    <span className={styles.name} title={label}>
      {label}
    </span>
  );
  if (!expandable) {
    return (
      <span className={styles.toggle}>
        <span className={styles.chevron} />
        {name}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`${styles.toggle} ${styles.expander}`}
      aria-expanded={open}
      aria-label={`${open ? "Hide" : "Show"} ${label} fields`}
      onClick={onToggle}
    >
      <svg
        className={styles.chevron}
        width="10"
        height="10"
        viewBox="0 0 10 10"
        fill="none"
        aria-hidden="true"
      >
        <path d={open ? "M1 3l4 4 4-4" : "M3 1l4 4-4 4"} stroke="currentColor" strokeWidth="1.5" />
      </svg>
      {name}
    </button>
  );
}
