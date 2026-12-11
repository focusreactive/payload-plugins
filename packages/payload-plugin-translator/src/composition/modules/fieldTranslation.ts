import { createFieldRoute } from "../../server/features/translate-field/index.js";
import { BUILT_IN_MODULE_NAMES } from "../../server/modules/plugin-config/builtInNames.js";
import { registerBuiltIn } from "../../server/modules/plugin-config/builtInRegistry.js";
import type { TranslationModule } from "../../server/modules/plugin-config/index.js";

/**
 * A synchronous `POST {basePath}/field`: one declared field, read from the *saved* document —
 * nothing queued, nothing persisted. Its control comes from `withFieldTranslation(field)`, not from
 * `components`.
 *
 * @since 2.0.0
 */
export function fieldTranslation(): TranslationModule {
  return registerBuiltIn({
    name: BUILT_IN_MODULE_NAMES.fieldTranslation,
    setup(ctx, internals) {
      for (const route of createFieldRoute({
        managed: internals.managed,
        schemaMap: internals.schemaMap,
        translationProvider: internals.translationProvider,
        walk: internals.walk,
        fieldTextLimit: internals.settings.fieldTextLimit,
      })) {
        ctx.addRoute(route);
      }
    },
  });
}
