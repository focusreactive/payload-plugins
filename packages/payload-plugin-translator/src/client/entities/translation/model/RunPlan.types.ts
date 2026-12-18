import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState";
import type { LocaleCode } from "../../../../types/wire/primitives";
import type { TranslationScope } from "./DocumentEnqueue.types";
import type { CheckState } from "./FieldSelection.types";
import type { LocaleRow } from "./localeRow";
import type { LocalePick, RunDraft } from "./RunDraft.types";
import type { OfferAbilities } from "./RunOffer.types";

export type RunScope = Exclude<TranslationScope, { kind: "anew" }>;

export type PlannedLocale = {
  readonly locale: LocaleCode;
  readonly row: LocaleRow["kind"];
  readonly offered: boolean;
  readonly check: CheckState;
  readonly pick: LocalePick | null;
  readonly unanswered: boolean;
  readonly scope: RunScope;
  readonly fields: number;
  readonly total: number;
};

export type RunPlan = {
  readonly live: boolean;
  readonly locales: readonly PlannedLocale[];
  readonly ticked: readonly PlannedLocale[];
  readonly fields: number;
  readonly upToDate: boolean;
};

export type PlanInput = {
  readonly state: Pick<DocumentTranslationState, "tree" | "locales" | "run">;
  readonly abilities: OfferAbilities;
  readonly draft: RunDraft;
};
