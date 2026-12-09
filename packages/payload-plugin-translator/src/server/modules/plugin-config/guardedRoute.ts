import type { Endpoint } from "payload";

import type { TranslatorGate } from "../../../types/TranslatorAccess.types.js";
import { holdsGate } from "../../shared/access/holdsGate.js";
import { ServerResponse } from "../../shared/http/ServerResponse.js";
import { withErrorHandler } from "../../shared/http/withErrorHandler.js";

import type { ModuleRoute } from "./ModuleRoute.types.js";

const NO_RESPONSE = "The route answered nothing.";

/**
 * The gate is asked outside `withErrorHandler`, so a navigation a gate throws (`redirect()`) reaches the framework instead of becoming a 500.
 */
export function guardedRoute(route: ModuleRoute, gate: TranslatorGate, path: string): Endpoint {
  const handle = withErrorHandler(async (req) => {
    const response: unknown = await route.handler(req);
    return response instanceof Response
      ? response
      : ServerResponse.internalServerError(NO_RESPONSE);
  });

  // security-allow raw-endpoint: the only endpoint the plugin builds; it answers 401 without a user, asks the route's named right, and runs the handler inside withErrorHandler. everyRegisteredRouteIsGuarded.test.ts and guardedRoute.test.ts pin it
  return {
    path,
    method: route.method,
    handler: async (req) => {
      if (!req.user) return ServerResponse.unauthorized();
      if (!(await holdsGate(gate, req))) return ServerResponse.forbidden();
      return handle(req);
    },
  };
}
