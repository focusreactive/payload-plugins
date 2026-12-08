"use client";

import type { LocaleState } from "../../../../types/wire/DocumentTranslationState.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import { UnmatchedTag, formerOriginalOf } from "../../../entities/translation/index.js";

import styles from "./styles.module.scss";

type LocaleNotesProps = {
  state: LocaleState;
  source: LocaleCode;
  labelOf: (locale: LocaleCode) => string;
};

export function LocaleNotes({ state, source, labelOf }: LocaleNotesProps) {
  const formerOriginal = formerOriginalOf(state.content, source);
  const blocks = (state.rows?.unlinkedLists ?? []).reduce(
    (sum, { targetRows }) => sum + targetRows,
    0
  );
  return (
    <>
      {formerOriginal && (
        <span className={styles.formerOriginal}>
          from {labelOf(formerOriginal)} — former original
        </span>
      )}
      {blocks > 0 && <UnmatchedTag blocks={blocks} />}
    </>
  );
}
