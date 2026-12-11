import { TRANSLATE } from "../../modules/plugin-config/rights.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { GetListStateHandler } from "./handler.js";
import type { GetListStateConfig } from "./model.js";

/**
 * Reuses the host's existing `collection-status` action, so this read needs no new entry in a
 * host's access config.
 */
export function createGetListStateRoute(
  config: GetListStateConfig,
  runRecordStoreFactory: RunRecordStoreFactory
): ModuleRoute {
  const handler = new GetListStateHandler(config, runRecordStoreFactory);

  return {
    path: ENDPOINTS.listState.path,
    method: ENDPOINTS.listState.method,
    right: TRANSLATE,
    handler: handler.handle.bind(handler),
  };
}
