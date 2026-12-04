// The translation PORT (contract) only. The implementation lives in src/translation-providers
// (outside core) so the core barrel stays dependency-free (no `openai`).
export type {
  TranslationProvider,
  DocumentRef,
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
} from "./TranslationProvider.interface.js";
export type { CallBudget } from "./CallBudget.types.js";
export type { ProviderCapabilities } from "./ProviderCapabilities.types.js";
