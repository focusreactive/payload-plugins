"use client";

import classNames from "classnames";
import { type ReactNode, useRef } from "react";

import { useTextCut } from "../../../shared/lib/utils/react/useTextCut";
import { Hint } from "../../../shared/ui/Hint/index";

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
      <Hint text={cut ? text : ""}>
        <p
          ref={line}
          role={tone}
          tabIndex={-1}
          className={classNames(styles.text, tone === "alert" && styles.alert)}
        >
          {text}
        </p>
      </Hint>
      {aside}
    </div>
  );
}
