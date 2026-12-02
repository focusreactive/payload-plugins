import type { PayloadRequest } from "payload";

import type { AccessGuard } from "../access/types.js";
import { ServerResponse } from "./ServerResponse.js";

/**
 * Wraps handler with access check.
 * Returns 401 Unauthorized for a request with no user, whatever the guard,
 * and 403 Forbidden if the access guard denies the request.
 */
export function withAccessCheck(
  handler: (req: PayloadRequest) => Promise<Response>,
  access?: AccessGuard
): (req: PayloadRequest) => Promise<Response> {
  return async (req) => {
    if (!req.user) return ServerResponse.unauthorized();
    if (access && !(await access.check({ req }))) return ServerResponse.forbidden();
    return handler(req);
  };
}
