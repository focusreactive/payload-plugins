import type { LeafFailureCode } from "../../core/translation-pipeline/types/index.js";

export type FieldFailure = LeafFailureCode | "call-failed";

type FieldName = string;

export type Verdicts = Record<FieldName, readonly FieldFailure[]>;

export type Answer = { kind: "reply"; text: string } | { kind: "error"; message: string };

export type Judgement = {
  verdicts: Verdicts;
  plainUntouched: boolean;
  marksReordered: boolean;
  answer: Answer;
};
