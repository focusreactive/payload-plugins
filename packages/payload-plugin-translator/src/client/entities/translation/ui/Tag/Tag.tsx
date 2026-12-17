"use client";

import { Hint } from "../../../../shared/ui/Hint/index";

import styles from "./styles.module.scss";

type TagProps = {
  look: "filled" | "outlined" | "inverted";
  word: string;
  meaning: string;
  glyph?: string;
  count?: number;
};

export function Tag({ look, word, meaning, glyph, count }: TagProps) {
  return (
    <Hint text={meaning}>
      <span
        // ARIA 1.2 prohibits aria-label on a role-less span: without `img`, screen readers
        // may read the glyph, count and word instead of `meaning`.
        role="img"
        aria-label={meaning}
        className={`${styles.tag} ${styles[look]}`}
      >
        {glyph !== undefined && <span className={styles.glyph}>{glyph} </span>}
        {count !== undefined && `${count} `}
        {word}
      </span>
    </Hint>
  );
}
