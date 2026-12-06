import type { TargetRowAnswer } from "../../../core/domain/row-pairing/index.js";

/**
 * Why a row of the locale's own has no source row to translate from.
 */
export type UnpairedBecause = Extract<TargetRowAnswer, { kind: "alone" }>["because"] | "unsaved";
