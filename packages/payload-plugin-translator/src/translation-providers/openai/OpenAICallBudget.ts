import type { CallBudget } from "../../core/domain/translation-providers/index.js";
import type { OpenAIStructuredOutput } from "./askOpenAI.js";

/**
 * Characters that came back inside the measured latency. Against `gpt-5.4-mini` on 2026-12-04,
 * 22 560 returned in 26.4 s and 56 400 timed out; this sits just under the first.
 */
const MEASURED_CHARACTERS = 22_000;

/**
 * `json_object` declares no schema to overflow, so only characters bind. A call cannot hold more
 * entries than characters, so this is as high as an honest entry ceiling goes.
 */
const NO_SCHEMA_TO_OVERFLOW = MEASURED_CHARACTERS;

const UNDER_STRICT_SCHEMA_PROPERTY_CEILING = 100;

/**
 * Defaults, not measurements of your model: the character number comes from one measurement, and
 * the entry number sits well under the strict schema's property ceiling. `assertCallBudgetIsHonest`
 * from this package's testing entry point is how you check either against the model you ship.
 *
 * A paragraph is charged one entry per formatting run and no boundary divides it by runs, so a
 * paragraph with more runs than `maxEntries` keeps its source language and is logged.
 *
 * @since 2.0.0
 */
export const OPENAI_CALL_BUDGET: Readonly<Record<OpenAIStructuredOutput, CallBudget>> = {
  json_schema: {
    maxCharacters: MEASURED_CHARACTERS,
    maxEntries: UNDER_STRICT_SCHEMA_PROPERTY_CEILING,
  },
  json_object: { maxCharacters: MEASURED_CHARACTERS, maxEntries: NO_SCHEMA_TO_OVERFLOW },
};
