import { TRANSLATE } from "../../modules/plugin-config/rights";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types";

import type { TaskRunnerFactory } from "../../modules/task-runner/index";
import type { RunRecordStoreFactory } from "../../modules/runs/index";
import { ENDPOINTS } from "../../../types/wire/endpoints";

import { routesFor } from "../_lib/routesFor";
import { RunTranslationHandler } from "./handler";
import type { RunConfig } from "./model";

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
