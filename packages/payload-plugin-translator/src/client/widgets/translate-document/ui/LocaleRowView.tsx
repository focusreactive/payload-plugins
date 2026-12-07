"use client";

import { useState } from "react";

import type { LocaleState, TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type DocumentAddress,
  type PlannedLocale,
  LocaleStatus,
  localeRowOf,
  rowScopeText,
  treeModeOf,
} from "../../../entities/translation/index.js";
import { LocaleActions, useLocaleActions } from "../../../features/locale-actions/index.js";
import { Checkbox } from "../../../shared/ui/Checkbox/index.js";

import { LocaleFields } from "./LocaleFields.js";
import { LocaleNotes } from "./LocaleNotes.js";
import { LocaleToggle } from "./LocaleToggle.js";
import type { RunDrafting } from "./RunDraft.types.js";
import styles from "./styles.module.scss";

type LocaleRowViewProps = {
  document: DocumentAddress;
  state: LocaleState;
  tree: readonly TreeNode[];
  excluded: readonly string[];
  source: LocaleCode;
  labelOf: (locale: LocaleCode) => string;
  planned: PlannedLocale;
  documentRunLive: boolean;
  runCommandPending: boolean;
  drafting: RunDrafting;
  now: Date;
};

export function LocaleRowView({
  document,
  state,
  tree,
  excluded,
  source,
  labelOf,
  planned,
  documentRunLive,
  runCommandPending,
  drafting,
  now,
}: LocaleRowViewProps) {
  const [expanded, setExpanded] = useState(false);
  const row = localeRowOf(state);
  const mode = treeModeOf(row);
  const label = labelOf(state.locale);
  const isOpen = expanded && mode !== null;
  const actions = useLocaleActions(document, state.locale);
  const { offer } = planned;
  const defaultTicked = offer.kind === "offered" && offer.defaultTicked;
  const muted = documentRunLive && row.kind !== "queued" && row.kind !== "translating";

  return (
    <li
      className={isOpen ? `${styles.locale} ${styles.open}` : styles.locale}
      data-muted={muted || undefined}
    >
      <div className={styles.row}>
        {offer.kind === "offered" && (
          <Checkbox
            className={styles.include}
            aria-label={`Include ${label} in the run`}
            checked={planned.ticked}
            disabled={runCommandPending}
            onChange={(event) => drafting.tick(state.locale, event.target.checked, defaultTicked)}
          />
        )}
        <LocaleToggle
          expandable={mode !== null}
          open={isOpen}
          label={label}
          onToggle={() => setExpanded(!isOpen)}
        />
        <span className={styles.status}>
          <LocaleStatus row={row} labelOf={labelOf} now={now} />
          {offer.kind === "offered" && (
            <span className={styles.scope}>{rowScopeText(planned)}</span>
          )}
        </span>
        <LocaleNotes state={state} source={source} labelOf={labelOf} />
        <LocaleActions
          localeLabel={label}
          sourceLabel={labelOf(source)}
          row={row}
          blocked={documentRunLive || runCommandPending}
          actions={actions}
        />
      </div>
      {isOpen && (
        <LocaleFields
          mode={mode}
          state={state}
          pick={planned.pick}
          onPick={
            offer.kind === "offered" && !runCommandPending
              ? (pick) => drafting.pick(state.locale, pick, defaultTicked)
              : null
          }
          localeLabel={label}
          sourceLabel={labelOf(source)}
          tree={tree}
          excluded={excluded}
        />
      )}
    </li>
  );
}
