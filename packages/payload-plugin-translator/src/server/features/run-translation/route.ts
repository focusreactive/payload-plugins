import type { Endpoint } from "payload";

import { withErrorHandler, withAccessCheck, type TranslatorAccess } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { RunTranslationHandler } from "./handler.js";
import type { RunConfig } from "./model.js";
import { DEFAULT_BASE_PATH } from "../../../settings.js";

/**
 * Creates the run translation endpoint
 */
export function createRunRoute(
  config: RunConfig,
  taskRunnerFactory: TaskRunnerFactory,
  runRecordStoreFactory: RunRecordStoreFactory,
  access: TranslatorAccess,
  basePath = DEFAULT_BASE_PATH
): Endpoint {
  const handler = new RunTranslationHandler(config, taskRunnerFactory, runRecordStoreFactory);

  // security-allow raw-endpoint: withAccessCheck asks the host's "run" gate before the handler; everyRegisteredRouteIsGuarded.test.ts boots the plugin and pins that every registered route refuses when a gate says no
  return {
    path: `${basePath}${ENDPOINTS.runNow.path}`,
    method: ENDPOINTS.runNow.method,
    handler: withAccessCheck(withErrorHandler(handler.handle.bind(handler)), access, "run"),
  };
}
