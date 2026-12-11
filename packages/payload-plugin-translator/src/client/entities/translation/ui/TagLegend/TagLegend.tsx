"use client";

import type { ReactNode } from "react";

import { DRIFT_MEANING, DRIFT_ORDER, DriftTag } from "../DriftTag/index.js";
import { UNMATCHED_LEGEND } from "../../model/unmatchedBlockWords.js";
import { UnmatchedTag } from "../UnmatchedTag/index.js";

import styles from "./styles.module.scss";

const ENTRIES: readonly { key: string; tag: ReactNode; meaning: string }[] = [
  ...DRIFT_ORDER.map((drift) => ({
    key: drift,
    tag: <DriftTag drift={drift} />,
    meaning: DRIFT_MEANING[drift],
  })),
  {
    key: "unmatched",
    tag: <UnmatchedTag blocks={1} />,
    meaning: UNMATCHED_LEGEND,
  },
];

export function TagLegend() {
  return (
    <dl className={styles.legend}>
      {ENTRIES.map(({ key, tag, meaning }) => (
        <div key={key} className={styles.entry}>
          <dt>{tag}</dt>
          <dd>{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}
