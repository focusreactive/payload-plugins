import { TRANSLATE } from "../../modules/plugin-config/rights.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

import type { RunRecordStoreFactory } from "../../modules/runs/index.js";

import type { GetCollectionStatusConfig } from "./model.js";
import { GetCollectionStatusHandler } from "./handler.js";

/**
 * Creates the get collection status endpoint
 */
export function createGetCollectionStatusRoute(
  config: GetCollectionStatusConfig,
  runRecordStoreFactory: RunRecordStoreFactory
): ModuleRoute {
  const handler = new GetCollectionStatusHandler(config, runRecordStoreFactory);

  return {
    path: "/collection/:collection_slug",
    method: "get",
    right: TRANSLATE,
    handler: handler.handle.bind(handler),
  };
}
