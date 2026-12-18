import { TRANSLATE } from "../../modules/plugin-config/rights";
import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types";

import { withJsonBody } from "../../shared/index";
import { ENDPOINTS } from "../../../types/wire/endpoints";
import { routesFor } from "../_lib/routesFor";

import type { StalenessConfig } from "./model";
import { GetDocumentStalenessHandler } from "./getDocumentStaleness.handler";
import { DismissStalenessHandler } from "./dismissStaleness.handler";

export function createGetDocumentStalenessRoute(config: StalenessConfig): ModuleRoute[] {
  const handler = new GetDocumentStalenessHandler(config);

  return routesFor(
    config.managed,
    {
      path: "/stale/:collection_slug/:collection_id",
      method: "get",
      right: TRANSLATE,
      handler: handler.handle.bind(handler),
    },
    {
      path: "/global/:global_slug/stale",
      method: "get",
      right: TRANSLATE,
      handler: handler.handleGlobal.bind(handler),
    }
  );
}

export function createDismissStalenessRoute(config: StalenessConfig): ModuleRoute[] {
  const handler = new DismissStalenessHandler(config);

  return routesFor(
    config.managed,
    {
      path: ENDPOINTS.dismissStaleness.path,
      method: ENDPOINTS.dismissStaleness.method,
      right: TRANSLATE,
      handler: withJsonBody(handler.handle.bind(handler)),
    },
    {
      path: ENDPOINTS.globalDismissStaleness.path,
      method: ENDPOINTS.globalDismissStaleness.method,
      right: TRANSLATE,
      handler: withJsonBody(handler.handleGlobal.bind(handler)),
    }
  );
}
