import type { Endpoint } from "payload";

import { withErrorHandler, withAccessCheck, type TranslatorAccess } from "../../shared/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";

import type { GetCollectionStatusConfig } from "./model.js";
import { GetCollectionStatusHandler } from "./handler.js";
import { DEFAULT_BASE_PATH } from "../../../settings.js";

/**
 * Creates the get collection status endpoint
 */
export function createGetCollectionStatusRoute(
  config: GetCollectionStatusConfig,
  runRecordStoreFactory: RunRecordStoreFactory,
  access: TranslatorAccess,
  basePath = DEFAULT_BASE_PATH
): Endpoint {
  const handler = new GetCollectionStatusHandler(config, runRecordStoreFactory);

  return {
    path: `${basePath}/collection/:collection_slug`,
    method: "get",
    handler: withAccessCheck(
      withErrorHandler(handler.handle.bind(handler)),
      access,
      "collection-status"
    ),
  };
}
