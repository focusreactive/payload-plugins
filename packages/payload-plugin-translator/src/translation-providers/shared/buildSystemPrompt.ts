import type { DocumentAddress } from "../../core/domain/document-address/index.js";
import type { LanguageCode } from "../../core/domain/translation-providers/index.js";

type PromptAddition = string;

/**
 * Context handed to a {@link SystemPromptBuilder}.
 *
 * @since 0.11.0
 */
export type SystemPromptContext = {
  sourceLng: LanguageCode;
  targetLng: LanguageCode;
  defaultPrompt: string;
  /**
   * @since 0.18.0
   * @since 1.0.0 always present.
   * @since 2.0.0 a union: narrow on `kind` before reading `collection` and `id`.
   */
  document: DocumentAddress;
};

/**
 * Builds a custom system prompt for translation.
 *
 * @since 0.11.0
 * @since 0.18.0 may answer with a promise, so a builder can read from the CMS before it answers.
 */
export type SystemPromptBuilder = (context: SystemPromptContext) => string | Promise<string>;

/**
 * Produces the system prompt sent with a translation request.
 *
 * The default wording is handed to `systemPrompt` builders as `defaultPrompt`, so consumers extend
 * this exact string — changing it changes every custom prompt built on it.
 */
export async function buildSystemPrompt(args: {
  sourceLng: string;
  targetLng: string;
  override?: SystemPromptBuilder;
  document: DocumentAddress;
  /**
   * Joined after the override's result, one blank line between: an override may ignore
   * `defaultPrompt`, so a rule the plugin must deliver cannot ride inside it.
   */
  alwaysAppend?: readonly PromptAddition[];
}): Promise<string> {
  const { sourceLng, targetLng, override, alwaysAppend = [], document } = args;

  const defaultPrompt = `Translate the values from the JSON that the user will send you from ${sourceLng} into ${targetLng}. Keep all JSON keys exactly as they are, only translate the values.
The response should be a valid JSON object with the same structure and keys as the input, but with translated values.
Maintain any special formatting, placeholders, or variables within the values if they exist.`;

  const prompt = override
    ? await override({
        sourceLng,
        targetLng,
        defaultPrompt,
        document,
      })
    : defaultPrompt;

  return [prompt, ...alwaysAppend].join("\n\n");
}
