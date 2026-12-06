import type { PayloadRequest } from "payload";

import { askTheGuard } from "../access/askTheGuard.js";
import type { TranslatorAction } from "../../../types/TranslatorAction.js";
import type { TranslatorAccess } from "../access/types.js";
import { ServerResponse } from "./ServerResponse.js";

export function withAccessCheck(
  handler: (req: PayloadRequest) => Promise<Response>,
  access: TranslatorAccess,
  action: TranslatorAction
): (req: PayloadRequest) => Promise<Response> {
  return async (req) => {
    if (!req.user) return ServerResponse.unauthorized();
    if (!(await askTheGuard(access, req, action))) return ServerResponse.forbidden();
    return handler(req);
  };
}
