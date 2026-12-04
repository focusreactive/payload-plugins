import type { CallBudget } from "../../core/domain/translation-providers/index.js";
import type { OpenAIStructuredOutput } from "./askOpenAI.js";

/**
 * Characters that came back inside the measured latency. 22 560 returned in 26.4 s against the
 * model this package was measured on, and 56 400 timed out; this sits just under the first.
 */
const MEASURED_CHARACTERS = 22_000;

/** Not a ceiling anyone measured: `json_object` has none, and this stands in for "no limit". */
const NO_SCHEMA_TO_OVERFLOW = 100_000;

/**
 * What one call to OpenAI will carry, per structured-output envelope.
 *
 * Both ceilings are **defaults, not measurements of your model**: the character number comes from
 * one measurement against one model, and the entry number is chosen to sit well under the strict
 * schema's property ceiling rather than against it. `assertCallBudgetIsHonest` from this package's
 * testing entry point is how you find out whether either holds for the model you ship.
 *
 * `json_schema` carries a per-model ceiling on how many properties a reply schema may declare, and
 * this package emits one property per value sent. `json_object` asks only for valid JSON, so no
 * such ceiling exists and only length binds.
 *
 * One consequence worth knowing before you adopt this: a rich-text paragraph costs one entry per
 * formatting run, and no boundary divides a paragraph by its runs. A paragraph with more runs than
 * `maxEntries` therefore keeps its source language and is logged, where before it was sent whole.
 * Raise `maxEntries` if your model's schema takes more, and use the testing kit to find out.
 *
 * @since 1.0.0
 */
export const OPENAI_CALL_BUDGET: Readonly<Record<OpenAIStructuredOutput, CallBudget>> = {
  json_schema: { maxCharacters: MEASURED_CHARACTERS, maxEntries: 100 },
  // This envelope declares no schema to overflow, so the number is only high enough that any
  // document of real text runs out of characters first.
  json_object: { maxCharacters: MEASURED_CHARACTERS, maxEntries: NO_SCHEMA_TO_OVERFLOW },
};
