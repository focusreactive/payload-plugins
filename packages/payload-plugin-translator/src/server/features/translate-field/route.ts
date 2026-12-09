import { TRANSLATE } from "../../modules/plugin-config/rights.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

import { withJsonBody } from "../../shared/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import type { FieldTranslationConfig } from "./model.js";
import { TranslateFieldHandler } from "./handler.js";

/**
 * Creates the synchronous field-translation endpoint: `POST {basePath}/field`.
 */
export function createFieldRoute(config: FieldTranslationConfig): ModuleRoute {
  // Passed through whole: naming the fields here is how one gets dropped without the build noticing.
  const handler = new TranslateFieldHandler(config);

  return {
    path: ENDPOINTS.translateField.path,
    method: ENDPOINTS.translateField.method,
    right: TRANSLATE,
    handler: withJsonBody(handler.handle.bind(handler)),
  };
}
