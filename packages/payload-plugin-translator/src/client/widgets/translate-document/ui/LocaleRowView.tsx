"use client";

import { useState } from "react";

import type { LocaleState, TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type DocumentAddress,
  LocaleStatus,
  NotLinkedTag,
  formerOriginalOf,
  localeRowOf,
  treeModeOf,
} from "../../../entities/translation/index.js";
import { LocaleActions, useLocaleActions } from "../../../features/locale-actions/index.js";
import { TranslateFields } from "../../../features/translate-fields/index.js";

import { LocaleToggle } from "./LocaleToggle.js";
import styles from "./styles.module.scss";
import { useTreeMenu } from "./useTreeMenu.js";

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
  const actions = useLocaleActions(document, state.locale);
  const menu = useTreeMenu({ row, label, sourceLabel: labelOf(source), startBlocked, actions });

  const common = {
    document,
    locale: state.locale,
    localeLabel: label,
    sourceLabel: labelOf(source),
    tree,
    excluded,
    startBlocked,
    menu,
  };

  return (
    <li className={isOpen ? `${styles.locale} ${styles.open}` : styles.locale}>
      <div className={styles.row}>
        <LocaleToggle
          expandable={mode !== null}
          open={isOpen}
          label={label}
          onToggle={() => setExpanded(!isOpen)}
        />
        <LocaleStatus row={row} labelOf={labelOf} now={now} />
        {formerOriginal && (
          <span className={styles.formerOriginal}>
            from {labelOf(formerOriginal)} — former original
          </span>
        )}
        {unlinked.length === 1 && (
          <NotLinkedTag
            meaning={`1 list not linked to ${labelOf(source)} — choose in the fields`}
          />
        )}
        {unlinked.length > 1 && (
          <NotLinkedTag
            count={unlinked.length}
            word="lists not linked"
            meaning={`${unlinked.length} lists not linked to ${labelOf(source)} — choose in the fields`}
          />
        )}
        <LocaleActions
          localeLabel={label}
          sourceLabel={labelOf(source)}
          row={row}
          startBlocked={startBlocked}
          actions={actions}
          open={isOpen}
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
