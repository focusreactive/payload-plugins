import { TRANSLATE, TRANSLATE_IN_BULK } from "../../modules/plugin-config/rights";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types";

import { withJsonBody } from "../../shared/index";
import type { TaskRunnerFactory } from "../../modules/task-runner/index";
import type { RunRecordStoreFactory } from "../../modules/runs/index";
import { ENDPOINTS } from "../../../types/wire/endpoints";

import { routesFor } from "../_lib/routesFor";
import type { EnqueueConfig } from "./model";
import { EnqueueTranslationHandler } from "./handler";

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
