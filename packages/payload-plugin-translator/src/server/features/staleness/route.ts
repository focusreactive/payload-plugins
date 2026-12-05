import type { Endpoint } from "payload";

import {
  withErrorHandler,
  withAccessCheck,
  withJsonBody,
  type TranslatorAccess,
} from "../../shared/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import type { StalenessConfig } from "./model.js";
import { GetDocumentStalenessHandler } from "./getDocumentStaleness.handler.js";
import { DismissStalenessHandler } from "./dismissStaleness.handler.js";
import { DEFAULT_BASE_PATH } from "../../../settings.js";

export function createGetDocumentStalenessRoute(
  config: StalenessConfig,
  access: TranslatorAccess,
  basePath = DEFAULT_BASE_PATH
): Endpoint {
  const handler = new GetDocumentStalenessHandler(config);

  // security-allow raw-endpoint: withAccessCheck asks the host's "document-staleness" gate before the handler; everyRegisteredRouteIsGuarded.test.ts boots the plugin and pins that every registered route refuses when a gate says no
  return {
    path: `${basePath}/stale/:collection_slug/:collection_id`,
    method: "get",
    handler: withAccessCheck(
      withErrorHandler(handler.handle.bind(handler)),
      access,
      "document-staleness"
    ),
  };
}

export function createDismissStalenessRoute(
  config: StalenessConfig,
  access: TranslatorAccess,
  basePath = DEFAULT_BASE_PATH
): Endpoint {
  const handler = new DismissStalenessHandler(config);

  // security-allow raw-endpoint: withAccessCheck asks the host's "dismiss-staleness" gate before the handler; everyRegisteredRouteIsGuarded.test.ts boots the plugin and pins that every registered route refuses when a gate says no
  return {
    path: `${basePath}${ENDPOINTS.dismissStaleness.path}`,
    method: ENDPOINTS.dismissStaleness.method,
    handler: withAccessCheck(
      withErrorHandler(withJsonBody(handler.handle.bind(handler))),
      access,
      "dismiss-staleness"
    ),
  };
}
