import type { BarState } from "./BarState.types.js";

export type LiveBarState = Extract<BarState, { kind: "queued" | "translating" }>;

export type FailedBarState = Extract<BarState, { kind: "failed" }>;

export type IdleWordsState = Extract<
  BarState,
  { kind: "up-to-date" | "nothing-ticked" | "unanswered" }
>;

export type IdleWords = {
  readonly line: string;
  readonly button: string;
};

export type LocaleLabel = string;

export type LabelOf = (locale: string) => LocaleLabel;

export type RunControlNames = {
  readonly translate: string;
  readonly runNow: string;
  readonly cancel: string;
  readonly retry: string;
};
