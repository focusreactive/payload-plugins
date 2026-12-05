import type { Endpoint } from "payload";

import {
  withErrorHandler,
  withAccessCheck,
  withJsonBody,
  type TranslatorAccess,
} from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { CancelHandler } from "./handler.js";
import type { CancelConfig } from "./model.js";
import { DEFAULT_BASE_PATH } from "../../../settings.js";

/**
 * Creates the cancel endpoint
 */
export function createCancelRoute(
  config: CancelConfig,
  taskRunnerFactory: TaskRunnerFactory,
  runRecordStoreFactory: RunRecordStoreFactory,
  access: TranslatorAccess,
  basePath = DEFAULT_BASE_PATH
): Endpoint {
  const handler = new CancelHandler(config, taskRunnerFactory, runRecordStoreFactory);

  // security-allow raw-endpoint: withAccessCheck asks the host's "cancel" gate before the handler; everyRegisteredRouteIsGuarded.test.ts boots the plugin and pins that every registered route refuses when a gate says no
  return {
    path: `${basePath}${ENDPOINTS.cancel.path}`,
    method: ENDPOINTS.cancel.method,
    handler: withAccessCheck(
      withErrorHandler(withJsonBody(handler.handle.bind(handler))),
      access,
      "cancel"
    ),
  };
}
