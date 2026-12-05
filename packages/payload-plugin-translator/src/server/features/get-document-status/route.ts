import type { Endpoint } from "payload";

import { withErrorHandler, withAccessCheck, type TranslatorAccess } from "../../shared/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";

import type { GetDocumentStatusConfig } from "./model.js";
import { GetDocumentStatusHandler } from "./handler.js";
import { DEFAULT_BASE_PATH } from "../../../settings.js";

/**
 * Creates the get document status endpoint
 */
export function createGetDocumentStatusRoute(
  config: GetDocumentStatusConfig,
  runRecordStoreFactory: RunRecordStoreFactory,
  access: TranslatorAccess,
  basePath = DEFAULT_BASE_PATH
): Endpoint {
  const handler = new GetDocumentStatusHandler(config, runRecordStoreFactory);

  // security-allow raw-endpoint: withAccessCheck asks the host's "document-status" gate before the handler; everyRegisteredRouteIsGuarded.test.ts boots the plugin and pins that every registered route refuses when a gate says no
  return {
    path: `${basePath}/document/:collection_slug/:collection_id`,
    method: "get",
    handler: withAccessCheck(
      withErrorHandler(handler.handle.bind(handler)),
      access,
      "document-status"
    ),
  };
}
