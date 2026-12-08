"use client";

import classNames from "classnames";
import { type ReactNode, useRef } from "react";

import { useTextCut } from "./useTextCut.js";

import styles from "./styles.module.scss";

type BarLineProps = {
  text: string;
  error: Error | null;
  tone: "status" | "alert";
  aside?: ReactNode;
};

export function BarLine({ text, error, tone, aside }: BarLineProps) {
  const line = useRef<HTMLParagraphElement>(null);
  const shown = error?.message ?? text;
  const role = error ? "alert" : tone;
  const cut = useTextCut(line, shown);
  return (
    <div className={styles.line}>
      <p
        ref={line}
        role={role}
        tabIndex={-1}
        title={cut ? shown : undefined}
        className={classNames(styles.text, role === "alert" && styles.alert)}
      >
        {shown}
      </p>
      {aside}
    </div>
  );
}
