import { TRANSLATE, TRANSLATE_IN_BULK } from "../../modules/plugin-config/rights.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

import type { TaskRunnerFactory } from "../../modules/task-runner/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { routesFor } from "../_lib/routesFor.js";
import { RetryCollectionHandler } from "./collectionHandler.js";
import { RetryTranslationHandler } from "./handler.js";
import type { CollectionRetryConfig } from "./RetryConfig.types.js";

export function createRetryRoute(
  config: CollectionRetryConfig,
  taskRunnerFactory: TaskRunnerFactory,
  runRecordStoreFactory: RunRecordStoreFactory
): ModuleRoute[] {
  const document = new RetryTranslationHandler(config, taskRunnerFactory, runRecordStoreFactory);
  const collection = new RetryCollectionHandler(config, taskRunnerFactory, runRecordStoreFactory);

  return [
    ...routesFor(
      config.managed,
      {
        path: ENDPOINTS.retry.path,
        method: ENDPOINTS.retry.method,
        right: TRANSLATE,
        handler: document.handle.bind(document),
      },
      {
        path: ENDPOINTS.globalRetry.path,
        method: ENDPOINTS.globalRetry.method,
        right: TRANSLATE,
        handler: document.handleGlobal.bind(document),
      }
    ),
    {
      path: ENDPOINTS.collectionRetry.path,
      method: ENDPOINTS.collectionRetry.method,
      right: TRANSLATE_IN_BULK,
      handler: collection.handle.bind(collection),
    },
  ];
}
