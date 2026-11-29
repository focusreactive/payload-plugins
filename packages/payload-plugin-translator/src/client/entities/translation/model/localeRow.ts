import type { ContentState, LocaleState } from "../../../../types/wire/DocumentTranslationState.js";
import type { IsoDateTime, LocaleCode } from "../../../../types/wire/primitives.js";
import type { RunState } from "../../../../types/wire/RunState.js";
import { driftCountsOf, hasDrift } from "./drift.js";
import type { DriftCounts } from "./drift.js";

type RunControls = { locales: readonly LocaleCode[] };

/** What one target locale's row says, and what it needs to offer its action. */
export type LocaleRow =
  | { kind: "up-to-date"; translatedAt: IsoDateTime }
  | { kind: "behind"; drift: DriftCounts; translatedAt: IsoDateTime }
  | { kind: "not-translated" }
  | { kind: "written-by-hand" }
  | { kind: "translated" }
  | ({ kind: "translating"; queuedAt: IsoDateTime } & RunControls)
  | ({ kind: "queued"; queuedAt: IsoDateTime } & RunControls)
  | ({ kind: "failed"; message: string } & RunControls)
  | ({ kind: "not-started"; failedLocale: LocaleCode } & RunControls);

/** `pick`: choose fields; `whole`: the tree is shown, but the locale goes in whole. */
export type TreeMode = "pick" | "whole";

function runRowOf(run: RunState): LocaleRow {
  const controls = { locales: run.locales };
  switch (run.status) {
    case "queued":
      return { kind: "queued", queuedAt: run.queuedAt, ...controls };
    case "running":
      return { kind: "translating", queuedAt: run.queuedAt, ...controls };
    case "failed":
      return { kind: "failed", message: run.message, ...controls };
    case "not-started":
      return { kind: "not-started", failedLocale: run.failedLocale, ...controls };
  }
}

function contentRowOf(content: ContentState): LocaleRow {
  switch (content.kind) {
    case "empty":
      return { kind: "not-translated" };
    case "untracked":
      return { kind: "written-by-hand" };
    case "filled":
      return { kind: "translated" };
    case "tracked": {
      const { verdicts, translatedAt } = content;
      const drift = driftCountsOf(Object.values(verdicts));
      if (!hasDrift(drift)) return { kind: "up-to-date", translatedAt };
      return { kind: "behind", drift, translatedAt };
    }
  }
}

/** A run outranks content: while a locale has one, the row is about the run. */
export function localeRowOf({ content, run }: Pick<LocaleState, "content" | "run">): LocaleRow {
  return run ? runRowOf(run) : contentRowOf(content);
}

const HOLDS_CONTENT: ReadonlySet<LocaleRow["kind"]> = new Set([
  "up-to-date",
  "behind",
  "written-by-hand",
  "translated",
]);

/**
 * A locale holding nothing takes the whole document: Payload refuses a partial write that leaves a
 * required field empty.
 */
export function treeModeOf(row: LocaleRow): TreeMode | null {
  if (HOLDS_CONTENT.has(row.kind)) return "pick";
  return row.kind === "not-translated" ? "whole" : null;
}
