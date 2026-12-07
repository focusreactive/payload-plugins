import type { DocumentRunState } from "../../../../types/wire/DocumentRunState.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import { isLiveRun } from "./documentPanelStatus.js";
import type { PickChange, RunDraft, RunKey, TickChange } from "./RunDraft.types.js";

export function emptyDraft(runKey: RunKey): RunDraft {
  return { runKey, tickOverrides: {}, editedPicks: {} };
}

export function runKeyOf(run: DocumentRunState | null): RunKey {
  return run !== null && isLiveRun(run) ? run.queuedAt : null;
}

export function draftUnder(draft: RunDraft, runKey: RunKey): RunDraft {
  return draft.runKey === runKey ? draft : emptyDraft(runKey);
}

export function withTick(draft: RunDraft, { locale, ticked, defaultTicked }: TickChange): RunDraft {
  const { [locale]: _previous, ...others } = draft.tickOverrides;
  const tickOverrides: Record<LocaleCode, boolean> =
    ticked === defaultTicked ? others : { ...others, [locale]: ticked };
  return { ...draft, tickOverrides };
}

export function withPickTicked(
  draft: RunDraft,
  { locale, pick, defaultTicked }: PickChange
): RunDraft {
  const picked = { ...draft, editedPicks: { ...draft.editedPicks, [locale]: pick } };
  return withTick(picked, { locale, ticked: true, defaultTicked });
}
