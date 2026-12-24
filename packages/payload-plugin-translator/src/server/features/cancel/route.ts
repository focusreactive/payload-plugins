import { TRANSLATE } from "../../modules/plugin-config/rights";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types";

import { withJsonBody } from "../../shared/index";
import type { TaskRunnerFactory } from "../../modules/task-runner/index";
import type { RunRecordStoreFactory } from "../../modules/runs/index";
import { ENDPOINTS } from "../../../types/wire/endpoints";

import { routesFor } from "../_lib/routesFor";
import { CancelHandler } from "./handler";
import type { CancelConfig } from "./model";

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
