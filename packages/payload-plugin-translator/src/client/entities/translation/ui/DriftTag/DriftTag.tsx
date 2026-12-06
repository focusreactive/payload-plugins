"use client";

import { Fragment } from "react";

import type { Drift, DriftCounts } from "../../model/drift.js";
import { plural } from "../../../../shared/lib/text/plural.js";

import styles from "./styles.module.scss";

const WORD: Readonly<Record<Drift, string>> = { changed: "Changed", empty: "Empty", added: "New" };

const MEANING: Readonly<Record<Drift, string>> = {
  changed: "The source changed since the translation",
  empty: "The last translation came back empty",
  added: "Not in the last translation — added later, or empty then",
};

const ORDER: readonly Drift[] = ["changed", "empty", "added"];

/*
 * `img` makes the tag one named thing: the short word is what a sighted reader scans, the full
 * meaning is what assistive tech reads, and the title repeats it on hover.
 */
function Tag({ drift, count }: { drift: Drift; count?: number }) {
  const meaning =
    count === undefined
      ? MEANING[drift]
      : `${plural(count, "field", "fields")} — ${MEANING[drift]}`;
  return (
    <span
      role="img"
      aria-label={meaning}
      title={meaning}
      className={`${styles.tag} ${styles[drift]}`}
    >
      {count !== undefined && `${count} `}
      {drift === "empty" && <span className={styles.bang}>! </span>}
      {WORD[drift]}
    </span>
  );
}

/** Why one field needs translating again. */
export function DriftTag({ drift }: { drift: Drift }) {
  return <Tag drift={drift} />;
}

/** The tags of several fields, with how many carry each; a tag no field carries is left out. */
export function DriftSummary({ counts }: { counts: DriftCounts }) {
  const shown = ORDER.filter((drift) => counts[drift] > 0);
  return (
    <span className={styles.summary}>
      {shown.map((drift, index) => (
        <Fragment key={drift}>
          {index > 0 && (
            <span className={styles.separator} aria-hidden="true">
              {" · "}
            </span>
          )}
          <Tag drift={drift} count={counts[drift]} />
        </Fragment>
      ))}
    </span>
  );
}

/** What each tag means, for the one explanation the tree offers. */
export function DriftLegend() {
  return (
    <dl className={styles.legend}>
      {ORDER.map((drift) => (
        <div key={drift} className={styles.entry}>
          <dt>
            <DriftTag drift={drift} />
          </dt>
          <dd>{MEANING[drift]}</dd>
        </div>
      ))}
    </dl>
  );
}
