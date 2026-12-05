export { createTranslationProvider } from "./shared/index.js";
export type { AskModel, ModelRequest, TranslationProviderConfig } from "./shared/index.js";
export type { JsonSchemaObject } from "./shared/index.js";
export {
  inlineMarksInstruction,
  canEncodeSegments,
  decodeSegments,
  encodeSegments,
} from "./shared/index.js";
export type { SystemPromptBuilder, SystemPromptContext } from "./shared/index.js";
export {
  TranslationProviderError,
  NoContentError,
  UnparseableReplyError,
  KeySetMismatchError,
  TransportError,
  ProviderConfigurationError,
} from "./shared/index.js";
export type { TranslationFailureCode } from "./shared/index.js";

export * from "./openai/index.js";
