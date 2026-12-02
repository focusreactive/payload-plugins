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

/**
 * The translator's HTTP surface as one bundle: the job API (enqueue / run / cancel /
 * cancel-by-collection / document status / collection status) plus the provenance-backed staleness
 * endpoints. The document and collection levels both contribute it; the plugin registers it once.
 * The staleness endpoints always register; without provenance they report no staleness.
 */
export function registerTranslationRoutes(
  guard: TranslatorGuard,
  { taskRunnerFactory, access, settings, provenanceServiceFactory }: TranslationRoutesDeps
): void {
  const { failedWindowMs, maxDocumentsPerRequest } = settings;
  registerEnqueueRoute(guard, { access, taskRunnerFactory, maxDocumentsPerRequest });
  registerRunRoute(guard, { access, taskRunnerFactory });
  registerCancelRoute(guard, { access, taskRunnerFactory });
  registerCancelByCollectionRoute(guard, { access, taskRunnerFactory });
  registerGetDocumentStatusRoute(guard, { taskRunnerFactory });
  registerGetCollectionStatusRoute(guard, { taskRunnerFactory, failedWindowMs });
  registerStalenessRoutes(guard, { provenanceServiceFactory });
}
