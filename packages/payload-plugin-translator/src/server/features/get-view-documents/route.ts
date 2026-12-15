import { TRANSLATE } from "../../modules/plugin-config/rights";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types";

import { withJsonBody } from "../../shared/index";
import { ENDPOINTS } from "../../../types/wire/endpoints";

import { GetViewDocumentsHandler } from "./handler";
import type { GetViewDocumentsConfig } from "./model";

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
