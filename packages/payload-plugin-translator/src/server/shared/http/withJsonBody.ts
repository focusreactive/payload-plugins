import type { PayloadRequest } from "payload";

import { ServerResponse } from "./ServerResponse.js";
import type { RouteHandler } from "./withErrorHandler.js";

/**
 * What any one request may carry. Large enough for a document's worth of field addresses and a long
 * list of ids; small enough that a mistyped request is refused rather than parsed.
 */
const MOST_BYTES_A_BODY_MAY_DECLARE = 65_536;

const isJson = (contentType: string | null): boolean => {
  return contentType?.split(";")[0]?.trim().toLowerCase() === "application/json";
};

/**
 * Judged from the headers, so a request that declares no length is let through and read as before.
 * Taking the body here instead would bound what is actually read, at the price of handing it on
 * through the one handler type every route shares; everyone who gets this far is signed in.
 */
export function withJsonBody(handler: RouteHandler): RouteHandler {
  return async (req: PayloadRequest) => {
    if (!isJson(req.headers.get("content-type"))) {
      return ServerResponse.unsupportedMediaType();
    }
    const declared = Number(req.headers.get("content-length") ?? 0);
    if (declared > MOST_BYTES_A_BODY_MAY_DECLARE) {
      return ServerResponse.payloadTooLarge(
        `This request declares ${declared} bytes; a translation request may carry ${MOST_BYTES_A_BODY_MAY_DECLARE}.`
      );
    }
    return await handler(req);
  };
}
