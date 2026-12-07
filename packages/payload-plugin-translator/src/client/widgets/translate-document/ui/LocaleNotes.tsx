"use client";

import type { LocaleState } from "../../../../types/wire/DocumentTranslationState.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import { NotLinkedTag, formerOriginalOf } from "../../../entities/translation/index.js";

import styles from "./styles.module.scss";

type LocaleNotesProps = {
  state: LocaleState;
  source: LocaleCode;
  labelOf: (locale: LocaleCode) => string;
};

export function LocaleNotes({ state, source, labelOf }: LocaleNotesProps) {
  const formerOriginal = formerOriginalOf(state.content, source);
  const unlinked = state.rows?.unlinkedLists ?? [];
  return (
    <>
      {formerOriginal && (
        <span className={styles.formerOriginal}>
          from {labelOf(formerOriginal)} — former original
        </span>
      )}
      {unlinked.length === 1 && (
        <NotLinkedTag meaning={`1 list not linked to ${labelOf(source)} — choose in the fields`} />
      )}
      {unlinked.length > 1 && (
        <NotLinkedTag
          count={unlinked.length}
          word="lists not linked"
          meaning={`${unlinked.length} lists not linked to ${labelOf(source)} — choose in the fields`}
        />
      )}
    </>
  );
}
