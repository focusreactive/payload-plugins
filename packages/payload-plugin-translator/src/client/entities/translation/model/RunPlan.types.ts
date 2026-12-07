import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { TranslationScope } from "./DocumentEnqueue.types.js";
import type { LocalePick, RunDraft } from "./RunDraft.types.js";
import type { OfferAbilities, RunOffer } from "./RunOffer.types.js";

export type RunScope = Exclude<TranslationScope, { kind: "anew" }>;

export type PlannedLocale = {
  readonly locale: LocaleCode;
  readonly offer: RunOffer;
  readonly ticked: boolean;
  readonly pick: LocalePick | null;
  readonly edited: boolean;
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
};

export type PlanInput = {
  readonly state: Pick<DocumentTranslationState, "tree" | "locales">;
  readonly abilities: OfferAbilities;
  readonly draft: RunDraft;
};
