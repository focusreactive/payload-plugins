"use client";

import { Tooltip } from "@payloadcms/ui";
import { type ReactNode, useState } from "react";

import styles from "./styles.module.scss";

export function Hint({ text, children }: { text: string; children: ReactNode }) {
  const [shown, setShown] = useState(false);
  return (
    <span
      className={styles.hint}
      onMouseEnter={() => setShown(true)}
      onMouseLeave={() => setShown(false)}
      onFocus={() => setShown(true)}
      onBlur={() => setShown(false)}
    >
      {children}
      <Tooltip show={shown}>{text}</Tooltip>
    </span>
  );
}
