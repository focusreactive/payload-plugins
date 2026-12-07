"use client";

import type { ReactNode } from "react";

import { DRIFT_MEANING, DRIFT_ORDER, DriftTag } from "../DriftTag/index.js";
import { NotLinkedTag } from "../NotLinkedTag/index.js";

import styles from "./styles.module.scss";

const NOT_LINKED_MEANING =
  "Not linked to the source — skipped until you choose. Tick the list to choose.";

const ENTRIES: readonly { key: string; tag: ReactNode; meaning: string }[] = [
  ...DRIFT_ORDER.map((drift) => ({
    key: drift,
    tag: <DriftTag drift={drift} />,
    meaning: DRIFT_MEANING[drift],
  })),
  {
    key: "not-linked",
    tag: <NotLinkedTag meaning={NOT_LINKED_MEANING} />,
    meaning: NOT_LINKED_MEANING,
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
