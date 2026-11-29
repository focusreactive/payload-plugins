import type { Endpoint } from "payload";

import { withErrorHandler, withAccessCheck } from "../../shared/index.js";
import type { AccessGuard } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { CancelHandler } from "./handler.js";
import type { CancelConfig } from "./model.js";

/**
 * Creates the cancel endpoint
 */
export function createCancelRoute(
  config: CancelConfig,
  taskRunnerFactory: TaskRunnerFactory,
  runRecordStoreFactory: RunRecordStoreFactory,
  access: AccessGuard,
  basePath = "/translate"
): Endpoint {
  const handler = new CancelHandler(config, taskRunnerFactory, runRecordStoreFactory);

  return {
    path: `${basePath}${ENDPOINTS.cancel.path}`,
    method: ENDPOINTS.cancel.method,
    handler: withAccessCheck(withErrorHandler(handler.handle.bind(handler)), access, "cancel"),
  };
}
