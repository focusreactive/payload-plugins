import { TRANSLATE } from "../../modules/plugin-config/rights.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { routesFor } from "../_lib/routesFor.js";
import { RunTranslationHandler } from "./handler.js";
import type { RunConfig } from "./model.js";

/**
 * Creates the run translation endpoint
 */
export function createRunRoute(
  config: RunConfig,
  taskRunnerFactory: TaskRunnerFactory,
  runRecordStoreFactory: RunRecordStoreFactory
): ModuleRoute[] {
  const handler = new RunTranslationHandler(config, taskRunnerFactory, runRecordStoreFactory);

  return routesFor(
    config.managed,
    {
      path: ENDPOINTS.runNow.path,
      method: ENDPOINTS.runNow.method,
      right: TRANSLATE,
      handler: handler.handle.bind(handler),
    },
    {
      path: ENDPOINTS.globalRunNow.path,
      method: ENDPOINTS.globalRunNow.method,
      right: TRANSLATE,
      handler: handler.handleGlobal.bind(handler),
    }
  );
}
