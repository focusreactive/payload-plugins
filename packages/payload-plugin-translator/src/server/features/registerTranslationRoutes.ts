import type { TranslatorGuard } from "../shared/index.js";
import type { TranslationContext } from "../modules/translation-levels/index.js";

import { registerEnqueueRoute } from "./enqueue-translation/index.js";
import { registerRunRoute } from "./run-translation/index.js";
import { registerCancelRoute } from "./cancel/index.js";
import { registerCancelByCollectionRoute } from "./cancel-by-collection/index.js";
import { registerGetDocumentStatusRoute } from "./get-document-status/index.js";
import { registerGetCollectionStatusRoute } from "./get-collection-status/index.js";
import { registerStalenessRoutes } from "./staleness/index.js";
import { registerTranslationTools } from "./registerTranslationTools.js";

export type TranslationRoutesDeps = Pick<
  TranslationContext,
  "taskRunnerFactory" | "access" | "provenanceServiceFactory" | "settings" | "collections"
>;

/** The staleness endpoints register even without provenance, and then report nothing stale. */
export function registerTranslationRoutes(
  guard: TranslatorGuard,
  deps: TranslationRoutesDeps
): void {
  const { taskRunnerFactory, access, settings, provenanceServiceFactory } = deps;
  const { failedWindowMs, maxDocumentsPerRequest } = settings;
  registerEnqueueRoute(guard, { access, taskRunnerFactory, maxDocumentsPerRequest });
  registerRunRoute(guard, { access, taskRunnerFactory });
  registerCancelRoute(guard, { access, taskRunnerFactory });
  registerCancelByCollectionRoute(guard, { access, taskRunnerFactory });
  registerGetDocumentStatusRoute(guard, { access, taskRunnerFactory });
  registerGetCollectionStatusRoute(guard, { access, taskRunnerFactory, failedWindowMs });
  registerStalenessRoutes(guard, { provenanceServiceFactory });
  registerTranslationTools(guard, deps);
}
