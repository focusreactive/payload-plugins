import { TRANSLATE } from "../../modules/plugin-config/rights";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types";

import type { RunRecordStoreFactory } from "../../modules/runs/index";

import { routesFor } from "../_lib/routesFor";
import type { GetDocumentStatusConfig } from "./model";
import { GetDocumentStatusHandler } from "./handler";

/**
 * Creates the get document status endpoint
 */
export function createGetDocumentStatusRoute(
  config: GetDocumentStatusConfig,
  runRecordStoreFactory: RunRecordStoreFactory
): ModuleRoute[] {
  const handler = new GetDocumentStatusHandler(config, runRecordStoreFactory);

  return routesFor(
    config.managed,
    {
      path: "/document/:collection_slug/:collection_id",
      method: "get",
      right: TRANSLATE,
      handler: handler.handle.bind(handler),
    },
    {
      path: "/global/:global_slug/document",
      method: "get",
      right: TRANSLATE,
      handler: handler.handleGlobal.bind(handler),
    }
  );
}
