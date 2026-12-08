"use client";

import type { IsoDateTime, LocaleCode } from "../../../../../types/wire/primitives.js";
import { clockTime } from "../../../../shared/lib/time/clockTime.js";
import { timeAgo } from "../../../../shared/lib/time/timeAgo.js";
import ColorIndicator from "../../../../shared/ui/ColorIndicator/index.js";
import InfoPopover from "../../../../shared/ui/InfoPopover/index.js";
import { hasGoneQuiet } from "../../model/goneQuiet.js";
import type { LocaleRow } from "../../model/localeRow.js";
import { DriftSummary } from "../DriftTag/index.js";

import styles from "./styles.module.scss";

type LocaleStatusProps = {
  row: LocaleRow;
  labelOf: (locale: LocaleCode) => string;
  now: Date;
};

const NoNews = ({ since }: { since: IsoDateTime }) => (
  <span className={`${styles.status} ${styles.warning}`}>
    <ColorIndicator $color="amber" className={styles.dot} />
    No news since {clockTime(since)}
  </span>
);

const WRITTEN_BY_HAND_WARNING = "No translation run wrote this text, and translating replaces it.";

/** What a target locale holds, in the panel's words. */
export function LocaleStatus({ row, labelOf, now }: LocaleStatusProps) {
  switch (row.kind) {
    case "up-to-date":
      return (
        <span className={styles.status}>
          Up to date <span className={styles.when}>{timeAgo(row.translatedAt, now)}</span>
        </span>
      );
    case "behind":
      return (
        <span className={styles.status}>
          <DriftSummary counts={row.drift} />
        </span>
      );
    case "not-translated":
      return <span className={styles.status}>Not translated</span>;
    case "written-by-hand":
      return (
        <span className={styles.status}>
          Written by hand
          <InfoPopover label="About text written by hand" content={WRITTEN_BY_HAND_WARNING} />
        </span>
      );
    case "translated":
      return <span className={styles.status}>Translated</span>;
    case "translating": {
      if (hasGoneQuiet(row.queuedAt, now)) return <NoNews since={row.queuedAt} />;
      return (
        <span className={styles.status}>
          <ColorIndicator $color="blue" $animated className={styles.dot} />
          Translating <span className={styles.when}>queued {timeAgo(row.queuedAt, now)}</span>
        </span>
      );
    }
    case "queued": {
      if (hasGoneQuiet(row.queuedAt, now)) return <NoNews since={row.queuedAt} />;
      return (
        <span className={styles.status}>
          <ColorIndicator $color="gray" className={styles.dot} />
          Queued
        </span>
      );
    }
    case "failed":
      return (
        <span className={`${styles.status} ${styles.error} ${styles.long}`}>
          <ColorIndicator $color="red" className={styles.dot} />
          <span className={styles.message}>Failed — {row.message}</span>
        </span>
      );
    case "not-started":
      return (
        <span className={`${styles.status} ${styles.long}`}>
          <span className={styles.message}>
            Skipped — the run stopped at {labelOf(row.failedLocale)}
          </span>
        </span>
      );
  }
}
