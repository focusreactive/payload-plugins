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
  toggledLocale,
  treeModeOf,
} from "../../../entities/translation/index.js";
import { LocaleActions, useLocaleCommands } from "../../../features/locale-actions/index.js";
import { Checkbox } from "../../../shared/ui/Checkbox/index.js";
import hit from "../../../shared/ui/HitArea/styles.module.scss";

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
  const commands = useLocaleCommands(document, state.locale);
  const { offered } = planned;
  const muted = documentRunLive && row.kind !== "queued" && row.kind !== "translating";

  return (
    <li
      className={isOpen ? `${styles.locale} ${styles.open}` : styles.locale}
      data-muted={muted || undefined}
    >
      <div className={styles.row}>
        {offered ? (
          <label className={`${styles.include} ${hit.hitArea}`}>
            <Checkbox
              aria-label={`Include ${label} in the run`}
              checked={planned.check === "checked"}
              mixed={planned.check === "mixed"}
              disabled={runCommandPending}
              onChange={() => drafting.set(state.locale, toggledLocale(planned, tree))}
            />
          </label>
        ) : (
          <span className={styles.include} aria-hidden="true" />
        )}
        <LocaleToggle
          expandable={mode !== null}
          open={isOpen}
          label={label}
          onToggle={() => setExpanded(!isOpen)}
        />
        <span className={styles.status}>
          <span className={styles.statusLine}>
            <LocaleStatus row={row} labelOf={labelOf} now={now} />
            <LocaleNotes state={state} source={source} labelOf={labelOf} />
          </span>
          {offered && <span className={styles.scope}>{rowScopeText(planned)}</span>}
        </span>
        <LocaleActions
          localeLabel={label}
          row={row}
          run={state.run}
          blocked={documentRunLive || runCommandPending}
          commands={commands}
        />
      </div>
      {isOpen && (
        <LocaleFields
          mode={mode}
          state={state}
          pick={planned.pick}
          onPick={
            offered && !runCommandPending
              ? (pick) => drafting.set(state.locale, { kind: "fields", pick })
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
