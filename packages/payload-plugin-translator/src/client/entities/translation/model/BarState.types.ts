import type { DocumentRunState } from "../../../../types/wire/DocumentRunState";
import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState";
import type { IsoDateTime, LocaleCode } from "../../../../types/wire/primitives";
import type { Abilities } from "../../../../types/wire/TranslateKitConfig";
import type { RunPlan } from "./RunPlan.types";

export type IdleBarState =
  | { readonly kind: "no-right" }
  | { readonly kind: "nothing-joinable" }
  | { readonly kind: "up-to-date" }
  | { readonly kind: "nothing-ticked" }
  | { readonly kind: "unanswered"; readonly locale: LocaleCode }
  | { readonly kind: "ready"; readonly locales: readonly LocaleCode[]; readonly fields: number };

type LiveRun = {
  readonly locales: readonly LocaleCode[];
  readonly undelivered: readonly LocaleCode[];
  readonly queuedAt: IsoDateTime;
  readonly may: DocumentRunState["may"];
};

export type BarState =
  | { readonly kind: "loading" }
  | { readonly kind: "unread" }
  | ({ readonly kind: "queued" } & LiveRun)
  | ({
      readonly kind: "translating";
      readonly current: LocaleCode;
      readonly position: number;
    } & LiveRun)
  | {
      readonly kind: "failed";
      readonly failedLocale: LocaleCode;
      readonly message: string;
      readonly retry: readonly LocaleCode[];
      readonly queuedAt: IsoDateTime;
      readonly may: DocumentRunState["may"];
      readonly idle: IdleBarState;
    }
  | IdleBarState;

export type BarInput = {
  readonly read: {
    readonly data: Pick<DocumentTranslationState, "run"> | undefined;
    readonly isError: boolean;
  };
  readonly abilities: Pick<Abilities, "translate">;
  readonly plan: RunPlan | null;
};
