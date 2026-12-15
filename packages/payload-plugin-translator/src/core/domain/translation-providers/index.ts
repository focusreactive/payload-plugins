// The translation PORT (contract) only. The implementation lives in src/translation-providers
// (outside core) so the core barrel stays dependency-free (no `openai`).
export type {
  TranslationProvider,
  LanguageCode,
  TranslationRequest,
  TranslationFailureCode,
  TranslationInput,
  TranslationOutput,
  TranslatableValue,
  TranslatedValue,
  Segment,
  SegmentId,
  ValueFailureCode,
} from "./TranslationProvider.interface";
export type { CallBudget } from "./CallBudget.types";
export type { ProviderCapabilities } from "./ProviderCapabilities.types";
