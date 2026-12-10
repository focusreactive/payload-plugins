"use client";

import classNames from "classnames";
import { type ReactNode, useRef } from "react";

import { useTextCut } from "./useTextCut.js";

import styles from "./styles.module.scss";

type BarLineProps = {
  text: string;
  tone: "status" | "alert";
  aside?: ReactNode;
};

export function BarLine({ text, tone, aside }: BarLineProps) {
  const line = useRef<HTMLParagraphElement>(null);
  const cut = useTextCut(line, text);
  return (
    <div className={styles.line}>
      <p
        ref={line}
        role={tone}
        tabIndex={-1}
        title={cut ? text : undefined}
        className={classNames(styles.text, tone === "alert" && styles.alert)}
      >
        {text}
      </p>
      {aside}
    </div>
  );
}
