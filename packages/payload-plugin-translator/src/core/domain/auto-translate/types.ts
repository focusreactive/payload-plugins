export const AUTO_TRANSLATE_CUSTOM_KEY = "translatorAutoTranslate";

/**
 * A collection's opt-in auto-translate rule. Present = opted in; absent = off.
 * @since 0.9.0
 */
export type AutoTranslateConfig = {
  /**
   * Translated from `localization.defaultLocale`, which is never a target.
   */
  targets: string[];
  /**
   * Delay (ms) before the queued run starts, coalescing rapid edits via the task runner's
   * per-(document, locale) supersession. `0`/omitted = enqueue immediately.
   */
  debounceMs?: number;
};
