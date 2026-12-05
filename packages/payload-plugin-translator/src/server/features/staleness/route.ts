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
