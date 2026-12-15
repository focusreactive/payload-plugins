import type { IsoDateTime, LocaleCode } from "../../../../types/wire/primitives";
import type { ListAnswers } from "./DocumentEnqueue.types";
import type { FieldSelection } from "./FieldSelection.types";

export type RunKey = IsoDateTime | null;

export type LocalePick = {
  readonly selection: FieldSelection;
  readonly answers: Readonly<ListAnswers>;
};

export type LocaleDraft =
  | { readonly kind: "fields"; readonly pick: LocalePick }
  | { readonly kind: "whole"; readonly ticked: boolean };

export type RunDraft = {
  readonly runKey: RunKey;
  readonly locales: Readonly<Record<LocaleCode, LocaleDraft>>;
};
