import type { Endpoint } from "payload";

import { withErrorHandler, withAccessCheck, type TranslatorAccess } from "../../shared/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";

import type { GetCollectionStatusConfig } from "./model.js";
import { GetCollectionStatusHandler } from "./handler.js";
import { DEFAULT_BASE_PATH } from "../../../settings.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

export function createGetCollectionStatusRoute(
  config: GetCollectionStatusConfig,
  runRecordStoreFactory: RunRecordStoreFactory,
  access: TranslatorAccess,
  basePath = DEFAULT_BASE_PATH
): Endpoint {
  const handler = new GetCollectionStatusHandler(config, runRecordStoreFactory);

  // security-allow raw-endpoint: withAccessCheck asks the host's "collection-status" gate before the handler; everyRegisteredRouteIsGuarded.test.ts boots the plugin and pins that every registered route refuses when a gate says no
  return {
    path: `${basePath}${ENDPOINTS.collectionStatus.path}`,
    method: ENDPOINTS.collectionStatus.method,
    handler: withAccessCheck(
      withErrorHandler(handler.handle.bind(handler)),
      access,
      "collection-status"
    ),
  };
}
