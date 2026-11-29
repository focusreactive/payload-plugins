import { z } from "zod";

import { isObject } from "../../kernel/utils/isObject.js";

import type { AutoTranslateConfig } from "./types.js";
import { AUTO_TRANSLATE_CUSTOM_KEY } from "./types.js";

// One of the three places the core reaches for zod; what the core may depend on is scanned by
// `core/__tests__/depends-on-zod-and-the-platform.test.ts`, which carries the reason.
const autoTranslateConfig = z.object({ targets: z.array(z.string()) });

/** A guard only: the schema is partial, so `.parse` would strip every member it does not list. */
function isAutoTranslateConfig(value: unknown): value is AutoTranslateConfig {
  return autoTranslateConfig.safeParse(value).success;
}

/**
 * Read a collection's auto-translate rule from its `custom` bag, or `null` when the collection is not
 * opted in. Payload-free (only the `custom` extension point is read), mirroring
 * `getFieldTranslationConfig` at the field level. Returns `null` when the key is absent OR holds a value
 * that is not a valid config, so a foreign `custom.{key}` collision can never crash a caller.
 *
 * @param collection - The collection to read (only its `custom` extension point is inspected).
 * @returns The auto-translate config, or `null` when absent/malformed.
 * @since 0.9.0
 */
export function getAutoTranslateConfig(collection: {
  custom?: Record<string, unknown>;
}): AutoTranslateConfig | null {
  if (!isObject(collection.custom)) return null;
  const value = collection.custom[AUTO_TRANSLATE_CUSTOM_KEY];
  return isAutoTranslateConfig(value) ? value : null;
}
