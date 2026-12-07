"use client";

import { Fragment } from "react";

import type { Drift, DriftCounts } from "../../model/drift.js";
import { plural } from "../../../../shared/lib/text/plural.js";
import { Tag } from "../Tag/index.js";

import styles from "./styles.module.scss";

const WORD: Readonly<Record<Drift, string>> = { changed: "Changed", empty: "Empty", added: "New" };

export const DRIFT_MEANING: Readonly<Record<Drift, string>> = {
  changed: "The source changed since the translation",
  empty: "The last translation came back empty",
  added: "Added after the translation, or was empty then",
};

export const DRIFT_ORDER: readonly Drift[] = ["changed", "empty", "added"];

function owesWork(drift: Drift): boolean {
  return drift !== "added";
}

export function DriftTag({ drift, fieldCount }: { drift: Drift; fieldCount?: number }) {
  const meaning =
    fieldCount === undefined
      ? DRIFT_MEANING[drift]
      : `${plural(fieldCount, "field", "fields")} — ${DRIFT_MEANING[drift]}`;
  return (
    <Tag
      look={owesWork(drift) ? "filled" : "outlined"}
      word={WORD[drift]}
      meaning={meaning}
      glyph={drift === "empty" ? "!" : undefined}
      count={fieldCount}
    />
  );
}

export function DriftSummary({ counts }: { counts: DriftCounts }) {
  const shown = DRIFT_ORDER.filter((drift) => counts[drift] > 0);
  return (
    <span className={styles.summary}>
      {shown.map((drift, index) => (
        <Fragment key={drift}>
          {index > 0 && (
            <span className={styles.separator} aria-hidden="true">
              {" · "}
            </span>
          )}
          <DriftTag drift={drift} fieldCount={counts[drift]} />
        </Fragment>
      ))}
    </span>
  );
}
