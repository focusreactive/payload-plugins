"use client";

import type { LocaleState, TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { LocalePick, TreeMode } from "../../../entities/translation/index.js";
import { TranslateFields } from "../../../features/translate-fields/index.js";

type LocaleFieldsProps = {
  mode: TreeMode;
  state: LocaleState;
  pick: LocalePick | null;
  onPick: ((pick: LocalePick) => void) | null;
  localeLabel: string;
  sourceLabel: string;
  tree: readonly TreeNode[];
  excluded: readonly string[];
};

export function LocaleFields({ mode, state, pick, onPick, ...common }: LocaleFieldsProps) {
  if (mode === "whole") return <TranslateFields {...common} mode="whole" />;
  if (pick === null) return null;
  return (
    <TranslateFields
      {...common}
      mode="pick"
      verdicts={state.content.kind === "tracked" ? state.content.verdicts : {}}
      missingRows={state.rows?.missingRows ?? []}
      unlinkedLists={state.rows?.unlinkedLists ?? []}
      pick={pick}
      onPick={onPick}
    />
  );
}
