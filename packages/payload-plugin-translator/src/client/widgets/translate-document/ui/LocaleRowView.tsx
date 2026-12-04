"use client";

import { useState } from "react";

import type { LocaleState, TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type DocumentAddress,
  LocaleStatus,
  formerOriginalOf,
  localeRowOf,
  treeModeOf,
} from "../../../entities/translation/index.js";
import { LocaleActions } from "../../../features/locale-actions/index.js";
import { TranslateFields } from "../../../features/translate-fields/index.js";

import { Chevron } from "./Chevron.js";
import styles from "./styles.module.scss";
import { UnlinkedNote } from "./UnlinkedNote.js";

type LocaleRowViewProps = {
  document: DocumentAddress;
  state: LocaleState;
  tree: readonly TreeNode[];
  excluded: readonly string[];
  source: LocaleCode;
  labelOf: (locale: LocaleCode) => string;
  startBlocked: boolean;
  now: Date;
};

export function LocaleRowView({
  document,
  state,
  tree,
  excluded,
  source,
  labelOf,
  startBlocked,
  now,
}: LocaleRowViewProps) {
  const [expanded, setExpanded] = useState(false);
  const row = localeRowOf(state);
  const mode = treeModeOf(row);
  const label = labelOf(state.locale);
  const isOpen = expanded && mode !== null;
  const formerOriginal = formerOriginalOf(state.content, source);
  const unlinked = state.rows?.unlinkedLists ?? [];

  const common = {
    document,
    locale: state.locale,
    localeLabel: label,
    sourceLabel: labelOf(source),
    tree,
    excluded,
    startBlocked,
  };

  return (
    <li className={isOpen ? `${styles.locale} ${styles.open}` : styles.locale}>
      <div className={styles.row}>
        <Chevron
          expandable={mode !== null}
          open={isOpen}
          label={label}
          onToggle={() => setExpanded(!isOpen)}
        />
        <span className={styles.name}>{label}</span>
        <LocaleStatus row={row} labelOf={labelOf} now={now} />
        {formerOriginal && (
          <span className={styles.formerOriginal}>
            from {labelOf(formerOriginal)} — former original
          </span>
        )}
        <UnlinkedNote lists={unlinked} tree={tree} />
        <LocaleActions
          document={document}
          locale={state.locale}
          localeLabel={label}
          row={row}
          startBlocked={startBlocked}
        />
      </div>
      {isOpen && mode === "pick" && (
        <TranslateFields
          {...common}
          mode="pick"
          verdicts={state.content.kind === "tracked" ? state.content.verdicts : {}}
          missingRows={state.rows?.missingRows ?? []}
          unlinkedLists={unlinked}
        />
      )}
      {isOpen && mode === "whole" && <TranslateFields {...common} mode="whole" />}
    </li>
  );
}
