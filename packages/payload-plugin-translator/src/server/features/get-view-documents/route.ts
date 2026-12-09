import { TRANSLATE } from "../../modules/plugin-config/rights.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

import { withJsonBody } from "../../shared/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { GetViewDocumentsHandler } from "./handler.js";
import type { GetViewDocumentsConfig } from "./model.js";

/**
 * A route of its own because the host's `baseFilter`/`baseListFilter` runs only on the server: a REST
 * read from the admin would match documents the list hides.
 */
export function createGetViewDocumentsRoute(config: GetViewDocumentsConfig): ModuleRoute {
  const handler = new GetViewDocumentsHandler(config);

  return {
    path: ENDPOINTS.viewDocuments.path,
    method: ENDPOINTS.viewDocuments.method,
    right: TRANSLATE,
    handler: withJsonBody(handler.handle.bind(handler)),
  };
}
