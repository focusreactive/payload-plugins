import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";

export type TranslateGate =
  | { state: "blocked"; reason: string }
  | {
      state: "open";
      documents: readonly [DocumentId, ...DocumentId[]];
      targets: readonly [LocaleCode, ...LocaleCode[]];
      list: ListTranslationState;
    };

export type OpenTranslateGate = Extract<TranslateGate, { state: "open" }>;
