import { TRANSLATE } from "../../modules/plugin-config/rights";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types";

import type { RunRecordStoreFactory } from "../../modules/runs/index";
import { ENDPOINTS } from "../../../types/wire/endpoints";

import type { GetCollectionStatusConfig } from "./model";
import { GetCollectionStatusHandler } from "./handler";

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
