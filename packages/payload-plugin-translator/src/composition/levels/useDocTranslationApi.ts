import { registerTranslationRoutes } from "../../server/features/registerTranslationRoutes.js";

import type { LevelContext } from "../../server/modules/translation-levels/index.js";

/**
 * Contribute the runner-agnostic document-translation API. Both `documentLevel` and
 * `collectionLevel` call this; the plugin registers a route bundle once per key.
 */
export function useDocTranslationApi(ctx: LevelContext): void {
  ctx.addRoutes("document-translation-api", (guard) => registerTranslationRoutes(guard, ctx));
}
