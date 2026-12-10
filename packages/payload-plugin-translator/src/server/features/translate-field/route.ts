import { TRANSLATE } from "../../modules/plugin-config/rights.js";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";

import { withJsonBody } from "../../shared/index.js";
import { ENDPOINTS } from "../../../types/wire/endpoints.js";

import { routesFor } from "../_lib/routesFor.js";
import type { FieldTranslationConfig } from "./model.js";
import { TranslateFieldHandler } from "./handler.js";

export function createFieldRoute(config: FieldTranslationConfig): ModuleRoute[] {
  const handler = new TranslateFieldHandler(config);

  return routesFor(
    config.managed,
    {
      path: ENDPOINTS.translateField.path,
      method: ENDPOINTS.translateField.method,
      right: TRANSLATE,
      handler: withJsonBody(handler.handle.bind(handler)),
    },
    {
      path: ENDPOINTS.globalTranslateField.path,
      method: ENDPOINTS.globalTranslateField.method,
      right: TRANSLATE,
      handler: withJsonBody(handler.handleGlobal.bind(handler)),
    }
  );
}
