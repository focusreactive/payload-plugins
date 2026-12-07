import { registerTranslationRoutes } from "../../server/features/registerTranslationRoutes.js";

import type { LevelContext } from "../../server/modules/translation-levels/index.js";

/** Both document and collection levels call this; the shared key registers the routes once. */
export function useDocTranslationApi(ctx: LevelContext): void {
  ctx.addRoutes("document-translation-api", (guard) => registerTranslationRoutes(guard, ctx));
}
