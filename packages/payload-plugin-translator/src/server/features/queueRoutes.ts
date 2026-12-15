import type { ModuleRoute } from "../modules/plugin-config/ModuleRoute.types.js";

import { createCancelRoute } from "./cancel/index.js";
import type { TranslationRoutesDeps } from "./createTranslationRoutes.js";
import { createRetryRoute } from "./retry-translation/index.js";
import { createRunRoute } from "./run-translation/index.js";

type QueueRoutesDeps = Pick<
  TranslationRoutesDeps,
  "taskRunnerFactory" | "runRecordStoreFactory" | "settings" | "managed" | "checks"
>;

export function queueRoutes(deps: QueueRoutesDeps): ModuleRoute[] {
  const { taskRunnerFactory, runRecordStoreFactory, settings, managed, checks } = deps;
  const { failedWindowMs, maxDocumentsPerRequest } = settings;
  const { stop, run, retry } = taskRunnerFactory.capabilities;

  return [
    ...(run
      ? createRunRoute(
          { managed, mayManageJobs: checks.mayManageJobs },
          taskRunnerFactory,
          runRecordStoreFactory
        )
      : []),
    ...(retry
      ? createRetryRoute(
          { managed, failedWindowMs, maxDocumentsPerRequest, mayManageJobs: checks.mayManageJobs },
          taskRunnerFactory,
          runRecordStoreFactory
        )
      : []),
    ...(stop
      ? createCancelRoute(
          {
            managed,
            maxDocumentsPerRequest,
            mayTranslateInBulk: checks.mayTranslateInBulk,
            mayManageJobs: checks.mayManageJobs,
          },
          taskRunnerFactory,
          runRecordStoreFactory
        )
      : []),
  ];
}
