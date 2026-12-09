import type { Endpoint } from "payload";

import {
  withAccessCheck,
  withErrorHandler,
  withJsonBody,
  type TranslatorAccess,
} from "../../shared/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";
import { DEFAULT_BASE_PATH } from "../../../settings.js";

import { GetViewDocumentsHandler } from "./handler.js";
import type { GetViewDocumentsConfig } from "./model.js";

/**
 * A route of its own because the host's `baseFilter`/`baseListFilter` runs only on the server: a REST
 * read from the admin would match documents the list hides.
 */
export function createGetViewDocumentsRoute(
  config: GetViewDocumentsConfig,
  access: TranslatorAccess,
  basePath = DEFAULT_BASE_PATH
): Endpoint {
  const handler = new GetViewDocumentsHandler(config);

  // security-allow raw-endpoint: withAccessCheck asks the host's "collection-status" gate before the handler; everyRegisteredRouteIsGuarded.test.ts boots the plugin and pins that every registered route refuses when a gate says no
  return {
    path: `${basePath}${ENDPOINTS.viewDocuments.path}`,
    method: ENDPOINTS.viewDocuments.method,
    handler: withAccessCheck(
      withErrorHandler(withJsonBody(handler.handle.bind(handler))),
      access,
      "collection-status"
    ),
  };
}
