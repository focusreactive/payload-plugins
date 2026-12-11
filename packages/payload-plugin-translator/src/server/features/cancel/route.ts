import { TRANSLATE } from "../../modules/plugin-config/rights.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

import { withJsonBody } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { routesFor } from "../_lib/routesFor.js";
import { CancelHandler } from "./handler.js";
import type { CancelConfig } from "./model.js";

/**
 * Creates the cancel endpoint
 */
export function createCancelRoute(
  config: CancelConfig,
  taskRunnerFactory: TaskRunnerFactory,
  runRecordStoreFactory: RunRecordStoreFactory
): ModuleRoute[] {
  const handler = new CancelHandler(config, taskRunnerFactory, runRecordStoreFactory);

  return routesFor(
    config.managed,
    {
      path: ENDPOINTS.cancel.path,
      method: ENDPOINTS.cancel.method,
      right: TRANSLATE,
      handler: withJsonBody(handler.handle.bind(handler)),
    },
    {
      path: ENDPOINTS.globalCancel.path,
      method: ENDPOINTS.globalCancel.method,
      right: TRANSLATE,
      handler: handler.handleGlobal.bind(handler),
    }
  );
}
