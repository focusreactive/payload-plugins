import type { Endpoint } from "payload";

import {
  withAccessCheck,
  withErrorHandler,
  withJsonBody,
  type TranslatorAccess,
} from "../../shared/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import type { FieldTranslationConfig } from "./model.js";
import { TranslateFieldHandler } from "./handler.js";
import { DEFAULT_BASE_PATH } from "../../../settings.js";

type CreateFieldRouteArgs = FieldTranslationConfig & {
  access: TranslatorAccess;
  basePath?: string;
};

/**
 * Creates the synchronous field-translation endpoint: `POST {basePath}/field`.
 * Wired with the same access + error-envelope plumbing as the document routes.
 */
export function createFieldRoute({
  access,
  basePath = DEFAULT_BASE_PATH,
  ...config
}: CreateFieldRouteArgs): Endpoint {
  // Passed through whole: naming the fields here is how one gets dropped without the build noticing.
  const handler = new TranslateFieldHandler(config);

  return {
    path: `${basePath}${ENDPOINTS.translateField.path}`,
    method: ENDPOINTS.translateField.method,
    handler: withAccessCheck(
      withErrorHandler(withJsonBody(handler.handle.bind(handler))),
      access,
      "translate-field"
    ),
  };
}
