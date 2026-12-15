import type { ProviderFacts } from "./ProviderFacts.types.js";
import { TranslatorError } from "./TranslatorError.js";
import { isEmpty } from "../kernel/utils/isEmpty.js";

export function factsOf(error: unknown): ProviderFacts {
  if (!(error instanceof Error)) return {};
  if (error instanceof TranslatorError && !isEmpty(error.facts)) return error.facts;
  return factsOf(error.cause);
}
