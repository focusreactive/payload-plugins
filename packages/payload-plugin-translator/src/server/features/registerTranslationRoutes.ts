import type { TranslatorGuard } from "../shared/index.js";
import type { TranslationContext } from "../modules/translation-levels/index.js";

import { registerEnqueueRoute } from "./enqueue-translation/index.js";
import { registerRunRoute } from "./run-translation/index.js";
import { registerCancelRoute } from "./cancel/index.js";
import { registerCancelByCollectionRoute } from "./cancel-by-collection/index.js";
import { registerGetDocumentStatusRoute } from "./get-document-status/index.js";
import { registerGetCollectionStatusRoute } from "./get-collection-status/index.js";
import { registerStalenessRoutes } from "./staleness/index.js";

export type TranslationRoutesDeps = Pick<
  TranslationContext,
  "taskRunnerFactory" | "access" | "provenanceServiceFactory" | "settings"
>;

/** The staleness endpoints register even without provenance, and then report nothing stale. */
export function registerTranslationRoutes(
  guard: TranslatorGuard,
  { taskRunnerFactory, access, settings, provenanceServiceFactory }: TranslationRoutesDeps
): void {
  const { failedWindowMs, maxDocumentsPerRequest } = settings;
  registerEnqueueRoute(guard, { access, taskRunnerFactory, maxDocumentsPerRequest });
  registerRunRoute(guard, { access, taskRunnerFactory });
  registerCancelRoute(guard, { access, taskRunnerFactory });
  registerCancelByCollectionRoute(guard, { access, taskRunnerFactory });
  registerGetDocumentStatusRoute(guard, { access, taskRunnerFactory });
  registerGetCollectionStatusRoute(guard, { access, taskRunnerFactory, failedWindowMs });
  registerStalenessRoutes(guard, { provenanceServiceFactory });
}
