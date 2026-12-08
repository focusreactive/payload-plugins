import { PARAGRAPH_FIELDS } from "./corpus.js";
import type { FieldFailure, Judgement } from "./Judgement.types.js";
import type { Row } from "./Row.types.js";

type Column = Exclude<keyof Row, "model" | "language" | "paragraphs usable" | "plain untouched">;

const columnOf = (failure: FieldFailure): Column => {
  switch (failure) {
    case "missing-segment":
    case "repeated-segment":
    case "unknown-segment":
    case "malformed":
    case "no-text":
      return failure;
    case "call-failed":
      return "call failed";
    default:
      return "other";
  }
};

export function tally(model: string, language: string, judgements: readonly Judgement[]): Row {
  const counts: Record<Column, number> = {
    "missing-segment": 0,
    "repeated-segment": 0,
    "unknown-segment": 0,
    malformed: 0,
    "no-text": 0,
    other: 0,
    "call failed": 0,
  };
  let usable = 0;

  for (const { verdicts } of judgements) {
    for (const failure of Object.values(verdicts).flat()) counts[columnOf(failure)] += 1;
    usable += PARAGRAPH_FIELDS.filter((field) => verdicts[field]?.length === 0).length;
  }

  const untouched = judgements.filter((judgement) => judgement.plainUntouched).length;
  return {
    model,
    language,
    "paragraphs usable": `${usable}/${judgements.length * PARAGRAPH_FIELDS.length}`,
    ...counts,
    "plain untouched": `${untouched}/${judgements.length}`,
  };
}
