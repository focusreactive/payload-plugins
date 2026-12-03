import type { TranslatableValue } from "../../domain/translation-providers/index.js";

/**
 * One piece of work inside a call: a whole value, or one part of a value too large to send whole.
 *
 * `part` and `ofParts` are what lets the merger settle a cut value all at once: a value is
 * translated only when every part came back, so the count has to travel with each piece.
 */
export type PlannedValue = {
  /** The value's index in the pipeline's text map — the key an answer settles back to. */
  readonly index: number;
  /** Position among the parts the value was cut into; `0` when it was sent whole. */
  readonly part: number;
  /** How many parts the value was cut into; `1` when it was sent whole. */
  readonly ofParts: number;
  readonly value: TranslatableValue;
};

export type PlannedCall = {
  readonly values: readonly PlannedValue[];
};

export type CallPlan = {
  readonly calls: readonly PlannedCall[];
  /** Indices whose value alone exceeds a ceiling and that no boundary could cut. */
  readonly oversized: readonly number[];
};
