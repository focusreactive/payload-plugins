import type { CollectionConfig, GlobalConfig } from "payload";

import type { AutoTranslateConfig } from "./core/domain/auto-translate/index.js";
import { AUTO_TRANSLATE_CUSTOM_KEY } from "./core/domain/auto-translate/index.js";

export type { AutoTranslateConfig };

/**
 * Enable opt-in **auto-translate** for a collection or a global: when a document's source-locale content changes
 * (and is published), the plugin automatically queues translations into the configured target locales.
 * Off by default — a collection or global is opted in only by wrapping it with this helper. The rule
 * is stamped onto its `custom` (the input is not mutated; a new entry is returned), mirroring
 * `withFieldTranslation` at the field level.
 *
 * Behaviour: fires only on a **published** source save (draft/autosave saves are ignored; a collection
 * or global without drafts treats every save as published); skips when no translatable content actually changed
 * (drift-gate); coalesces rapid edits via `debounceMs`; never re-triggers on its own translation
 * writes; and never fails the editor's save (best-effort). An automatic run translates the whole
 * document — there is no way to narrow it.
 *
 * **Requires a working task runner.** Auto-translate only ENQUEUES work — it runs via the plugin's
 * task runner (`createPayloadJobsRunner`) and its autorun loop. On serverless platforms such as
 * **Vercel**, cron-based autorun may not run automatically, so enqueued translations can sit
 * unexecuted until triggered — e.g. an external cron hitting the run-translation endpoint, or a
 * self-hosted worker. Ensure your deployment actually executes queued work before relying on this.
 *
 * @param entry - The collection or global to opt in. A global takes effect only when it is also
 * listed in the plugin's `globals`.
 * @param config - The rule to stamp; see {@link AutoTranslateConfig}.
 * @returns A new collection or global, of the same kind as the input, with the auto-translate rule
 * applied (the input is not mutated).
 *
 * @example
 * ```ts
 * import { withAutoTranslate } from '@focus-reactive/payload-plugin-translator'
 *
 * translatorPlugin({
 *   collections: [withAutoTranslate(Posts, { targets: ['de', 'fr'], debounceMs: 2000 })],
 *   translationProvider,
 *   runner,
 *   access: { translate: fromThePanel(isStaff) },
 *   modules: [],
 *   components: [],
 * })
 * ```
 *
 * @since 0.9.0 for a collection, 2.0.0 for a global
 */
export function withAutoTranslate<Entry extends CollectionConfig | GlobalConfig>(
  entry: Entry,
  config: AutoTranslateConfig
): Entry {
  return {
    ...entry,
    custom: {
      ...(entry.custom ?? {}),
      [AUTO_TRANSLATE_CUSTOM_KEY]: config,
    },
  };
}
