import type { TreeNode } from "../../../../types/wire/DocumentTranslationState.js";
import type { DocumentRunState } from "../../../../types/wire/DocumentRunState.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import { isLiveRun } from "./documentPanelStatus.js";
import { allAddresses } from "./fieldTree.js";
import type { LocaleDraft, RunDraft, RunKey } from "./RunDraft.types.js";
import type { PlannedLocale } from "./RunPlan.types.js";

export function emptyDraft(runKey: RunKey): RunDraft {
  return { runKey, locales: {} };
}

export function runKeyOf(run: DocumentRunState | null): RunKey {
  return run !== null && isLiveRun(run) ? run.queuedAt : null;
}

export function draftUnder(draft: RunDraft, runKey: RunKey): RunDraft {
  return draft.runKey === runKey ? draft : emptyDraft(runKey);
}

export function withLocale(draft: RunDraft, locale: LocaleCode, entry: LocaleDraft): RunDraft {
  return { ...draft, locales: { ...draft.locales, [locale]: entry } };
}

export function toggledLocale(
  { check, pick }: Pick<PlannedLocale, "check" | "pick">,
  tree: readonly TreeNode[]
): LocaleDraft {
  if (pick === null) return { kind: "whole", ticked: check !== "checked" };
  if (check === "checked") return { kind: "fields", pick: { selection: new Set(), answers: {} } };
  return {
    kind: "fields",
    pick: { selection: new Set(allAddresses(tree)), answers: pick.answers },
  };
}
