import { TRANSLATE } from "../../modules/plugin-config/rights";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types";

import { withJsonBody } from "../../shared/index";
import { ENDPOINTS } from "../../../types/wire/endpoints";

import { routesFor } from "../_lib/routesFor";
import type { FieldTranslationConfig } from "./model";
import { TranslateFieldHandler } from "./handler";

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
