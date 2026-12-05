import type { Endpoint } from "payload";

import { withAccessCheck, withErrorHandler, type TranslatorAccess } from "../../shared/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { GetListStateHandler } from "./handler.js";
import type { GetListStateConfig } from "./model.js";
import { DEFAULT_BASE_PATH } from "../../../settings.js";

/**
 * Reuses the host's existing `collection-status` action, so this read needs no new entry in a
 * host's access config.
 */
export function createGetListStateRoute(
  config: GetListStateConfig,
  runRecordStoreFactory: RunRecordStoreFactory,
  access: TranslatorAccess,
  basePath = DEFAULT_BASE_PATH
): Endpoint {
  const handler = new GetListStateHandler(config, runRecordStoreFactory);

  return {
    path: `${basePath}${ENDPOINTS.listState.path}`,
    method: ENDPOINTS.listState.method,
    handler: withAccessCheck(
      withErrorHandler(handler.handle.bind(handler)),
      access,
      "collection-status"
    ),
  };
}
