"use client";

import { useId } from "react";

import type { MenuItem } from "./MoreMenu.types.js";

import styles from "./styles.module.scss";

type MenuEntryProps = {
  item: MenuItem;
  onChoose: (item: MenuItem) => void;
};

export function MenuEntry({ item, onChoose }: MenuEntryProps) {
  const reasonId = useId();
  const { label, reason } = item;
  const disabled = reason !== null;
  return (
    <button
      type="button"
      className={styles.menuItem}
      aria-label={disabled ? label : undefined}
      aria-disabled={disabled || undefined}
      aria-describedby={disabled ? reasonId : undefined}
      onClick={disabled ? undefined : () => onChoose(item)}
    >
      {label}
      {disabled && (
        <span id={reasonId} className={styles.reason}>
          {reason}
        </span>
      )}
    </button>
  );
}
