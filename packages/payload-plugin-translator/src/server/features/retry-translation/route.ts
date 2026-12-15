import { TRANSLATE, TRANSLATE_IN_BULK } from "../../modules/plugin-config/rights";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types";

import type { TaskRunnerFactory } from "../../modules/task-runner/index";
import type { RunRecordStoreFactory } from "../../modules/runs/index";
import { ENDPOINTS } from "../../../types/wire/endpoints";

import { routesFor } from "../_lib/routesFor";
import { RetryCollectionHandler } from "./collectionHandler";
import { RetryTranslationHandler } from "./handler";
import type { CollectionRetryConfig } from "./RetryConfig.types";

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
