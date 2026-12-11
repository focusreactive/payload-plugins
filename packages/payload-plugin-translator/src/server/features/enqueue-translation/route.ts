import { TRANSLATE, TRANSLATE_IN_BULK } from "../../modules/plugin-config/rights.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

import { withJsonBody } from "../../shared/index.js";
import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { routesFor } from "../_lib/routesFor.js";
import type { EnqueueConfig } from "./model.js";
import { EnqueueTranslationHandler } from "./handler.js";

export function createEnqueueRoute(
  taskRunnerFactory: TaskRunnerFactory,
  runRecordStoreFactory: RunRecordStoreFactory,
  config: EnqueueConfig
): ModuleRoute[] {
  const handler = new EnqueueTranslationHandler(config, taskRunnerFactory, runRecordStoreFactory);

  return routesFor(
    config.managed,
    {
      path: ENDPOINTS.enqueue.path,
      method: ENDPOINTS.enqueue.method,
      right: TRANSLATE,
      handler: withJsonBody(handler.handleDocument.bind(handler)),
    },
    {
      path: ENDPOINTS.globalEnqueue.path,
      method: ENDPOINTS.globalEnqueue.method,
      right: TRANSLATE,
      handler: withJsonBody(handler.handleGlobal.bind(handler)),
    }
  );
}

export function createEnqueueListRoute(
  taskRunnerFactory: TaskRunnerFactory,
  runRecordStoreFactory: RunRecordStoreFactory,
  config: EnqueueConfig
): ModuleRoute {
  const handler = new EnqueueTranslationHandler(config, taskRunnerFactory, runRecordStoreFactory);

  return {
    path: ENDPOINTS.enqueueList.path,
    method: ENDPOINTS.enqueueList.method,
    right: TRANSLATE_IN_BULK,
    handler: withJsonBody(handler.handleList.bind(handler)),
  };
}
