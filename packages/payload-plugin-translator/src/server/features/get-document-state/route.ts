import type { Endpoint } from "payload";

import { withAccessCheck, withErrorHandler, type TranslatorAccess } from "../../shared/index.js";
import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { GetDocumentStateHandler } from "./handler.js";
import type { GetDocumentStateConfig } from "./model.js";
import { DEFAULT_BASE_PATH } from "../../../settings.js";

/**
 * Reuses the host's existing `document-status` action, so this read needs no new entry in a host's
 * access config.
 */
export function createGetDocumentStateRoute(
  config: GetDocumentStateConfig,
  runRecordStoreFactory: RunRecordStoreFactory,
  access: TranslatorAccess,
  basePath = DEFAULT_BASE_PATH
): Endpoint {
  const handler = new GetDocumentStateHandler(config, runRecordStoreFactory);

  return {
    path: `${basePath}${ENDPOINTS.documentState.path}`,
    method: ENDPOINTS.documentState.method,
    handler: withAccessCheck(
      withErrorHandler(handler.handle.bind(handler)),
      access,
      "document-status"
    ),
  };
}
