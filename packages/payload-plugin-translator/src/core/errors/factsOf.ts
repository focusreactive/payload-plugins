import type { ProviderFacts } from "./ProviderFacts.types";
import { TranslatorError } from "./TranslatorError";
import { isEmpty } from "../kernel/utils/isEmpty";

export function factsOf(error: unknown): ProviderFacts {
  if (!(error instanceof Error)) return {};
  if (error instanceof TranslatorError && !isEmpty(error.facts)) return error.facts;
  return factsOf(error.cause);
}
