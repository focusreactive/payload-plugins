/**
 * What writing a `TranslationProvider` by hand needs beyond the root entry point.
 */
export {
  canEncodeSegments,
  decodeSegments,
  encodeSegments,
} from "../translation-providers/index.js";
export type { TranslationFailureCode } from "../translation-providers/index.js";
export type { TranslationInput, TranslationOutput, TranslationRequest } from "../core/index.js";
