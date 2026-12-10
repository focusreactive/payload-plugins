import { TRANSLATE } from "../../modules/plugin-config/rights.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

import type { RunRecordStoreFactory } from "../../modules/runs/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { routesFor } from "../_lib/routesFor.js";
import { GetDocumentStateHandler } from "./handler.js";
import type { GetDocumentStateConfig } from "./model.js";

/**
 * Reuses the host's existing `document-status` action, so this read needs no new entry in a host's
 * access config.
 */
export function createGetDocumentStateRoute(
  config: GetDocumentStateConfig,
  runRecordStoreFactory: RunRecordStoreFactory
): ModuleRoute[] {
  const handler = new GetDocumentStateHandler(config, runRecordStoreFactory);

  return routesFor(
    config.managed,
    {
      path: ENDPOINTS.documentState.path,
      method: ENDPOINTS.documentState.method,
      right: TRANSLATE,
      handler: handler.handle.bind(handler),
    },
    {
      path: ENDPOINTS.globalDocumentState.path,
      method: ENDPOINTS.globalDocumentState.method,
      right: TRANSLATE,
      handler: handler.handleGlobal.bind(handler),
    }
  );
}
