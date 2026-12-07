import type { BarState } from "./BarState.types.js";

export type LiveBarState = Extract<BarState, { kind: "queued" | "translating" }>;

export type FailedBarState = Extract<BarState, { kind: "failed" }>;

export type IdleReasonState = Extract<
  BarState,
  { kind: "nothing-ticked" | "unanswered" | "empty-pick" }
>;

export type LabelOf = (locale: string) => string;

export type RunControlNames = {
  readonly translate: string;
  readonly runNow: string;
  readonly cancel: string;
  readonly retry: string;
};
