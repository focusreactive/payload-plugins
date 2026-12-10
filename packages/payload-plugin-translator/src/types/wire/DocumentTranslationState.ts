import type { DocumentId, IsoDateTime, LeafAddress, LocaleCode } from "./primitives.js";
import type { DocumentRunState } from "./DocumentRunState.js";
import type { RunState } from "./RunState.js";

/**
 * How one leaf of a translated locale stands against its source. A wire contract imports nothing
 * outside itself, so the engine's own union is a second spelling of these four words, pinned to
 * this one by `core/domain/provenance/__tests__/theVerdictVocabularyIsOne.pins.ts`.
 */
export type LeafVerdict = "current" | "drifted" | "unanswered" | "unrecorded";

/**
 * What a target locale holds. `untracked` is content with no record of a run — someone wrote it —
 * and is never folded into `empty`. `filled` is content where no records are kept at all.
 */
export type ContentState =
  | { kind: "empty" }
  | { kind: "untracked" }
  | { kind: "filled" }
  | {
      kind: "tracked";
      verdicts: Readonly<Record<LeafAddress, LeafVerdict>>;
      translatedAt: IsoDateTime;
      sourceLocale: LocaleCode;
    };

export type TreeNode =
  | { kind: "group"; label: string; address: LeafAddress; children: readonly TreeNode[] }
  | { kind: "own-rows"; label: string; address: LeafAddress; children: readonly TreeNode[] }
  | { kind: "leaf"; label: string; address: LeafAddress; required: boolean };

export type UnlinkedList = {
  address: LeafAddress;
  sourceRows: number;
  targetRows: number;
};

export type LocaleRows = {
  unlinkedLists: readonly UnlinkedList[];
  missingRows: readonly LeafAddress[];
};

export type LocaleState = {
  locale: LocaleCode;
  content: ContentState;
  run: RunState | null;
  rows: LocaleRows;
};

export type StateOfDocument = { collection: string; id: DocumentId } | { global: string };

export type DocumentTranslationState = StateOfDocument & {
  sourceLocale: LocaleCode;
  tree: readonly TreeNode[];
  excluded: readonly string[];
  locales: readonly LocaleState[];
  /**
   * `null` once the newest run delivered or was cancelled, or its failure is older than the window
   * a locale's own `run` shows it for.
   */
  run: DocumentRunState | null;
};
