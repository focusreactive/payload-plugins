import { TRANSLATE } from "../../modules/plugin-config/rights.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import type { GetCollectionStatusConfig } from "./model.js";
import { GetCollectionStatusHandler } from "./handler.js";

export function createGetCollectionStatusRoute(
  config: GetCollectionStatusConfig,
  runRecordStoreFactory: RunRecordStoreFactory
): ModuleRoute {
  const handler = new GetCollectionStatusHandler(config, runRecordStoreFactory);

  return {
    path: ENDPOINTS.collectionStatus.path,
    method: ENDPOINTS.collectionStatus.method,
    right: TRANSLATE,
    handler: handler.handle.bind(handler),
  };
}
